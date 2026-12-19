package com.bronzera.mybus.push;

import com.bronzera.mybus.auth.RateLimitExceededException;
import com.bronzera.mybus.location.LocationService;
import com.bronzera.mybus.route.RouteStop;
import com.bronzera.mybus.student.Student;
import com.bronzera.mybus.student.StudentRepository;
import com.bronzera.mybus.trip.Trip;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class PushNotificationService {

    private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);

    public static final String TYPE_STARTED = "started";
    public static final String TYPE_NEAR = "near";
    public static final String TYPE_NOT_RUNNING = "not_running";

    private static final int TOKEN_RATE_LIMIT_PER_MINUTE = 20;
    private static final Duration TOKEN_RATE_WINDOW = Duration.ofSeconds(60);
    private static final Duration TRIP_DEDUP_TTL = Duration.ofHours(12);
    private static final Duration NOT_RUNNING_DEDUP_TTL = Duration.ofHours(24);
    private static final Duration NEAR_STOPS_CACHE_TTL = Duration.ofMinutes(5);

    private final DeviceTokenRepository deviceTokenRepository;
    private final StudentRepository studentRepository;
    private final PushSender pushSender;
    private final StringRedisTemplate redisTemplate;
    private final EntityManager entityManager;
    private final MeterRegistry meterRegistry;
    private final double nearEtaMinutes;
    private final double nearDistanceMeters;

    public PushNotificationService(
        DeviceTokenRepository deviceTokenRepository,
        StudentRepository studentRepository,
        PushSender pushSender,
        StringRedisTemplate redisTemplate,
        EntityManager entityManager,
        MeterRegistry meterRegistry,
        @Value("${app.push.near-eta-minutes:5}") double nearEtaMinutes,
        @Value("${app.push.near-distance-meters:1000}") double nearDistanceMeters
    ) {
        this.deviceTokenRepository = deviceTokenRepository;
        this.studentRepository = studentRepository;
        this.pushSender = pushSender;
        this.redisTemplate = redisTemplate;
        this.entityManager = entityManager;
        this.meterRegistry = meterRegistry;
        this.nearEtaMinutes = nearEtaMinutes;
        this.nearDistanceMeters = nearDistanceMeters;
    }

    @Transactional
    public void registerOrRefreshToken(Long studentId, String token, DeviceToken.Platform platform, String appVersion) {
        enforceTokenRateLimit(studentId);

        Student student = studentRepository.findById(studentId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student not found"));

        String trimmedToken = token.trim();
        DeviceToken entity = deviceTokenRepository.findByToken(trimmedToken).orElseGet(DeviceToken::new);
        entity.setStudent(student);
        entity.setToken(trimmedToken);
        entity.setPlatform(platform);
        entity.setAppVersion(appVersion != null && !appVersion.isBlank() ? appVersion.trim() : null);
        entity.setLastSeenAt(OffsetDateTime.now());
        deviceTokenRepository.save(entity);
    }

    @Transactional
    public void deleteToken(Long studentId, String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        deviceTokenRepository.deleteByStudentIdAndToken(studentId, token.trim());
    }

    @Transactional(readOnly = true)
    public NotificationPrefsResponse getPrefs(Long studentId) {
        Student student = studentRepository.findById(studentId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student not found"));
        return NotificationPrefsResponse.from(student);
    }

    @Transactional
    public NotificationPrefsResponse updatePrefs(Long studentId, NotificationPrefsPatch patch) {
        Student student = studentRepository.findById(studentId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student not found"));

        if (patch.notifyStarted() != null) {
            student.setNotifyStarted(patch.notifyStarted());
        }
        if (patch.notifyNear() != null) {
            student.setNotifyNear(patch.notifyNear());
        }
        if (patch.notifyNotRunning() != null) {
            student.setNotifyNotRunning(patch.notifyNotRunning());
        }
        return NotificationPrefsResponse.from(studentRepository.save(student));
    }

    @Transactional
    public void notifyTripStarted(Long tripId, Long routeId, Trip.TripType tripType, String routeName, String busNumber) {
        List<Long> studentIds = findEligibleStudentsForRoute(routeId, tripType, "notify_started");
        List<Long> fresh = filterUnnotified("push:sent:started:" + tripId + ":", studentIds, TRIP_DEDUP_TTL);
        if (fresh.isEmpty()) {
            return;
        }

        List<String> tokens = deviceTokenRepository.findTokensByStudentIds(fresh);
        if (tokens.isEmpty()) {
            return;
        }

        LocalizedText text = copyForStarted("en", routeName, busNumber);
        PushMessage message = new PushMessage(
            TYPE_STARTED,
            text.title(),
            text.body(),
            Map.of(
                "type", TYPE_STARTED,
                "tripId", String.valueOf(tripId),
                "routeId", String.valueOf(routeId),
                "tripType", tripType.name()
            ),
            PushMessage.CHANNEL_BUS_UPDATES
        );
        dispatchAndRecord(tokens, message);
    }

    @Transactional
    public void checkAndNotifyNearStop(Trip trip, List<RouteStop> routeStops, double lat, double lon, double speedKmh) {
        if (routeStops == null || routeStops.isEmpty()) {
            return;
        }

        Set<Long> watchedStopIds = getWatchedNearStopIds(trip.getRoute().getId(), trip.getTripType());
        if (watchedStopIds.isEmpty()) {
            return;
        }

        double effectiveSpeedKmh = Math.max(20.0, speedKmh);
        String routeName = trip.getRoute().getName();
        String busNumber = trip.getRoute().getBus() != null ? trip.getRoute().getBus().getBusNumber() : "";

        for (RouteStop rs : routeStops) {
            Long stopId = rs.getStop().getId();
            if (!watchedStopIds.contains(stopId)) {
                continue;
            }

            double distanceMeters = LocationService.distanceMeters(
                lat, lon, rs.getStop().getLatitude(), rs.getStop().getLongitude()
            );
            double etaMinutes = (distanceMeters / 1000.0) / effectiveSpeedKmh * 60.0;
            if (distanceMeters > nearDistanceMeters && etaMinutes > nearEtaMinutes) {
                continue;
            }

            if (!markOnce("push:near_done:" + trip.getId() + ":" + stopId, TRIP_DEDUP_TTL)) {
                continue;
            }

            List<Long> studentIds = findEligibleStudentsForStop(trip.getRoute().getId(), stopId, trip.getTripType());
            List<Long> fresh = filterUnnotified("push:sent:near:" + trip.getId() + ":", studentIds, TRIP_DEDUP_TTL);
            if (fresh.isEmpty()) {
                continue;
            }

            List<String> tokens = deviceTokenRepository.findTokensByStudentIds(fresh);
            if (tokens.isEmpty()) {
                continue;
            }

            LocalizedText text = copyForNear("en", rs.getStop().getName(), busNumber, (int) Math.max(1, Math.round(etaMinutes)));
            PushMessage message = new PushMessage(
                TYPE_NEAR,
                text.title(),
                text.body(),
                Map.of(
                    "type", TYPE_NEAR,
                    "tripId", String.valueOf(trip.getId()),
                    "routeId", String.valueOf(trip.getRoute().getId()),
                    "stopId", String.valueOf(stopId),
                    "routeName", routeName != null ? routeName : ""
                ),
                PushMessage.CHANNEL_BUS_UPDATES
            );
            dispatchAndRecord(tokens, message);
        }
    }

    @Transactional
    public void notifyBusNotRunning(Long routeId, LocalDate alertDate, Trip.TripType tripType, String routeName, String busNumber) {
        List<Long> studentIds = findEligibleStudentsForRoute(routeId, tripType, "notify_not_running");
        String prefix = "push:sent:not_running:" + routeId + ":" + alertDate + ":" + tripType.name() + ":";
        List<Long> fresh = filterUnnotified(prefix, studentIds, NOT_RUNNING_DEDUP_TTL);
        if (fresh.isEmpty()) {
            return;
        }

        List<String> tokens = deviceTokenRepository.findTokensByStudentIds(fresh);
        if (tokens.isEmpty()) {
            return;
        }

        LocalizedText text = copyForNotRunning("en", routeName, busNumber);
        PushMessage message = new PushMessage(
            TYPE_NOT_RUNNING,
            text.title(),
            text.body(),
            Map.of(
                "type", TYPE_NOT_RUNNING,
                "routeId", String.valueOf(routeId),
                "alertDate", alertDate.toString(),
                "tripType", tripType.name()
            ),
            PushMessage.CHANNEL_BUS_UPDATES
        );
        dispatchAndRecord(tokens, message);
    }

    public LocalizedText copyForStarted(String lang, String routeName, String busNumber) {
        String label = busNumber != null && !busNumber.isBlank() ? "Bus " + busNumber : routeName;
        if ("ta".equalsIgnoreCase(lang)) {
            return new LocalizedText(
                "பேருந்து புறப்பட்டது",
                label + " (" + routeName + ") தனது பயணத்தைத் தொடங்கியுள்ளது."
            );
        }
        return new LocalizedText(
            "Bus started",
            label + " on " + routeName + " has started its trip."
        );
    }

    public LocalizedText copyForNear(String lang, String stopName, String busNumber, int etaMinutes) {
        String label = busNumber != null && !busNumber.isBlank() ? "Bus " + busNumber : "Your bus";
        if ("ta".equalsIgnoreCase(lang)) {
            return new LocalizedText(
                "பேருந்து உங்கள் நிறுத்தத்திற்கு அருகில் உள்ளது",
                label + " இன்னும் சுமார் " + etaMinutes + " நிமிடங்களில் " + stopName + " நிறுத்தத்தை அடையும்."
            );
        }
        return new LocalizedText(
            "Bus is near your stop",
            label + " is about " + etaMinutes + " min away from " + stopName + "."
        );
    }

    public LocalizedText copyForNotRunning(String lang, String routeName, String busNumber) {
        String label = busNumber != null && !busNumber.isBlank() ? "Bus " + busNumber : routeName;
        if ("ta".equalsIgnoreCase(lang)) {
            return new LocalizedText(
                "பேருந்து இன்னும் தொடங்கவில்லை",
                label + " (" + routeName + ") திட்டமிட்ட நேரத்தில் தொடங்கவில்லை."
            );
        }
        return new LocalizedText(
            "Bus not running",
            label + " on " + routeName + " has not started on schedule."
        );
    }

    private void dispatchAndRecord(List<String> tokens, PushMessage message) {
        Timer.Sample sample = Timer.start(meterRegistry);
        PushSender.SendResult result;
        try {
            result = pushSender.send(tokens, message);
        } finally {
            sample.stop(meterRegistry.timer("mybus.push.send", "type", message.type()));
        }

        if (result.sent() > 0) {
            meterRegistry.counter("mybus.push.sent", "type", message.type()).increment(result.sent());
        }
        if (result.failed() > 0) {
            meterRegistry.counter("mybus.push.failed", "type", message.type()).increment(result.failed());
        }
        if (result.invalidTokens() != null && !result.invalidTokens().isEmpty()) {
            deviceTokenRepository.deleteByTokenIn(result.invalidTokens());
            log.info("Removed {} invalid FCM device token(s) for type={}",
                result.invalidTokens().size(), message.type());
        }
    }

    private void enforceTokenRateLimit(Long studentId) {
        String key = "rl:device_token:" + studentId;
        try {
            Long count = redisTemplate.opsForValue().increment(key);
            if (count != null && count == 1L) {
                redisTemplate.expire(key, TOKEN_RATE_WINDOW);
            }
            if (count != null && count > TOKEN_RATE_LIMIT_PER_MINUTE) {
                throw new RateLimitExceededException("Too many device token updates. Please try again shortly.");
            }
        } catch (RateLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            log.debug("Redis rate-limit check failed for device token registration: {}", e.getMessage());
        }
    }

    private Set<Long> getWatchedNearStopIds(Long routeId, Trip.TripType tripType) {
        String key = "push:near_stops:" + routeId + ":" + tripType.name();
        try {
            String cached = redisTemplate.opsForValue().get(key);
            if (cached != null) {
                Set<Long> ids = new HashSet<>();
                if (!cached.isBlank()) {
                    for (String part : cached.split(",")) {
                        ids.add(Long.parseLong(part));
                    }
                }
                return ids;
            }
        } catch (Exception e) {
            log.debug("Redis read failed for {}: {}", key, e.getMessage());
        }

        @SuppressWarnings("unchecked")
        List<Number> rows = entityManager.createNativeQuery(
            "SELECT DISTINCT p.stop_id FROM student_route_pref p "
            + "JOIN student s ON s.id = p.student_id "
            + "WHERE p.route_id = :rid AND p.trip_type = :tt "
            + "AND s.active = true AND s.notify_near = true"
        )
            .setParameter("rid", routeId)
            .setParameter("tt", tripType.name())
            .getResultList();

        Set<Long> ids = new HashSet<>();
        for (Number n : rows) {
            ids.add(n.longValue());
        }

        try {
            String joined = ids.stream().map(String::valueOf).collect(Collectors.joining(","));
            redisTemplate.opsForValue().set(key, joined, NEAR_STOPS_CACHE_TTL);
        } catch (Exception e) {
            log.debug("Redis write failed for {}: {}", key, e.getMessage());
        }
        return ids;
    }

    @SuppressWarnings("unchecked")
    private List<Long> findEligibleStudentsForRoute(Long routeId, Trip.TripType tripType, String prefColumn) {
        List<Number> rows = entityManager.createNativeQuery(
            "SELECT DISTINCT p.student_id FROM student_route_pref p "
            + "JOIN student s ON s.id = p.student_id "
            + "WHERE p.route_id = :rid AND p.trip_type = :tt "
            + "AND s.active = true AND s." + prefColumn + " = true"
        )
            .setParameter("rid", routeId)
            .setParameter("tt", tripType.name())
            .getResultList();
        return rows.stream().map(Number::longValue).toList();
    }

    @SuppressWarnings("unchecked")
    private List<Long> findEligibleStudentsForStop(Long routeId, Long stopId, Trip.TripType tripType) {
        List<Number> rows = entityManager.createNativeQuery(
            "SELECT DISTINCT p.student_id FROM student_route_pref p "
            + "JOIN student s ON s.id = p.student_id "
            + "WHERE p.route_id = :rid AND p.stop_id = :sid AND p.trip_type = :tt "
            + "AND s.active = true AND s.notify_near = true"
        )
            .setParameter("rid", routeId)
            .setParameter("sid", stopId)
            .setParameter("tt", tripType.name())
            .getResultList();
        return rows.stream().map(Number::longValue).toList();
    }

    private List<Long> filterUnnotified(String keyPrefix, List<Long> studentIds, Duration ttl) {
        if (studentIds.isEmpty()) {
            return List.of();
        }
        List<Long> fresh = new ArrayList<>();
        for (Long sid : studentIds) {
            if (markOnce(keyPrefix + sid, ttl)) {
                fresh.add(sid);
            }
        }
        return fresh;
    }

    private boolean markOnce(String key, Duration ttl) {
        try {
            Boolean set = redisTemplate.opsForValue().setIfAbsent(key, "1", ttl);
            return Boolean.TRUE.equals(set);
        } catch (Exception e) {
            log.debug("Redis dedup check failed for push key: {}", e.getMessage());
            return true;
        }
    }

    public record LocalizedText(String title, String body) {}

    public record NotificationPrefsResponse(
        boolean notifyStarted,
        boolean notifyNear,
        boolean notifyNotRunning
    ) {
        public static NotificationPrefsResponse from(Student s) {
            return new NotificationPrefsResponse(
                s.isNotifyStarted(),
                s.isNotifyNear(),
                s.isNotifyNotRunning()
            );
        }
    }

    public record NotificationPrefsPatch(
        Boolean notifyStarted,
        Boolean notifyNear,
        Boolean notifyNotRunning
    ) {}
}
