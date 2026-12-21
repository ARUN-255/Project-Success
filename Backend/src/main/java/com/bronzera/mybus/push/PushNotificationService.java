package com.bronzera.mybus.push;


import com.bronzera.mybus.config.RedisRateLimits;
import com.bronzera.mybus.admin.Admin;
import com.bronzera.mybus.admin.AdminRepository;
import com.bronzera.mybus.auth.RateLimitExceededException;
import com.bronzera.mybus.location.LocationService;
import com.bronzera.mybus.route.RouteStop;
import com.bronzera.mybus.student.Student;
import com.bronzera.mybus.student.StudentRepository;
import com.bronzera.mybus.trip.Trip;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import jakarta.annotation.PreDestroy;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

@Service
public class PushNotificationService {

    private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);

    public static final String TYPE_STARTED = "started";
    public static final String TYPE_NEAR = "near";
    public static final String TYPE_NOT_RUNNING = "not_running";
    public static final String TYPE_TEST = "test";
    public static final String TYPE_ANNOUNCEMENT = "announcement";
    public static final String TYPE_ADMIN_NOT_RUNNING = "admin_not_running";
    public static final String TYPE_ADMIN_REQUEST = "admin_request";

    public static final String DEFAULT_LANGUAGE = "en";
    public static final String LANG_TAMIL = "ta";

    private static final int TOKEN_RATE_LIMIT_PER_MINUTE = 20;
    private static final Duration TOKEN_RATE_WINDOW = Duration.ofSeconds(60);
    private static final Duration TRIP_DEDUP_TTL = Duration.ofHours(12);
    private static final Duration NOT_RUNNING_DEDUP_TTL = Duration.ofHours(24);
    private static final Duration ANNOUNCEMENT_DEDUP_TTL = Duration.ofDays(30);
    private static final Duration NEAR_STOPS_CACHE_TTL = Duration.ofMinutes(5);
    private static final int NEAR_STOP_LOOKAHEAD = 3;

    private final DeviceTokenRepository deviceTokenRepository;
    private final AdminDeviceTokenRepository adminDeviceTokenRepository;
    private final AdminRepository adminRepository;
    private final StudentRepository studentRepository;
    private final PushSender pushSender;
    private final StringRedisTemplate redisTemplate;
    private final EntityManager entityManager;
    private final MeterRegistry meterRegistry;
    private final TransactionTemplate requiresNewTx;
    private final ExecutorService executor;
    private final double nearEtaMinutes;
    private final double nearDistanceMeters;

    public PushNotificationService(
        DeviceTokenRepository deviceTokenRepository,
        AdminDeviceTokenRepository adminDeviceTokenRepository,
        AdminRepository adminRepository,
        StudentRepository studentRepository,
        PushSender pushSender,
        StringRedisTemplate redisTemplate,
        EntityManager entityManager,
        MeterRegistry meterRegistry,
        PlatformTransactionManager transactionManager,
        @Value("${app.push.near-eta-minutes:5}") double nearEtaMinutes,
        @Value("${app.push.near-distance-meters:1000}") double nearDistanceMeters
    ) {
        this.deviceTokenRepository = deviceTokenRepository;
        this.adminDeviceTokenRepository = adminDeviceTokenRepository;
        this.adminRepository = adminRepository;
        this.studentRepository = studentRepository;
        this.pushSender = pushSender;
        this.redisTemplate = redisTemplate;
        this.entityManager = entityManager;
        this.meterRegistry = meterRegistry;
        this.requiresNewTx = new TransactionTemplate(transactionManager);
        this.requiresNewTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.executor = new ThreadPoolExecutor(
            2,
            2,
            0L,
            TimeUnit.MILLISECONDS,
            new ArrayBlockingQueue<>(200),
            r -> {
                Thread t = new Thread(r, "push-sender");
                t.setDaemon(true);
                return t;
            },
            new ThreadPoolExecutor.AbortPolicy()
        );
        this.nearEtaMinutes = nearEtaMinutes;
        this.nearDistanceMeters = nearDistanceMeters;
    }

    @PreDestroy
    public void shutdown() {
        executor.shutdown();
        try {
            if (!executor.awaitTermination(5, TimeUnit.SECONDS)) {
                executor.shutdownNow();
            }
        } catch (InterruptedException e) {
            executor.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }

    @Transactional
    public void registerOrRefreshToken(
        Long studentId,
        String token,
        DeviceToken.Platform platform,
        String appVersion,
        String language
    ) {
        enforceTokenRateLimit(studentId);

        Student student = studentRepository.findById(studentId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student not found"));

        String trimmedToken = token.trim();
        String normalizedLanguage = normalizeLanguage(language);
        DeviceToken entity = deviceTokenRepository.findByToken(trimmedToken).orElseGet(DeviceToken::new);
        if (entity.getStudent() != null && !entity.getStudent().getId().equals(studentId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Device token is already registered to another student");
        }
        entity.setStudent(student);
        entity.setToken(trimmedToken);
        entity.setPlatform(platform);
        entity.setAppVersion(appVersion != null && !appVersion.isBlank() ? appVersion.trim() : null);
        entity.setLanguage(normalizedLanguage);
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
        if (patch.notifyAnnouncements() != null) {
            student.setNotifyAnnouncements(patch.notifyAnnouncements());
        }
        return NotificationPrefsResponse.from(studentRepository.save(student));
    }

    public void notifyTripStarted(Long tripId, Long routeId, Trip.TripType tripType, String routeName, String busNumber) {
        runAfterCommit(() -> {
            List<Long> studentIds = findEligibleStudentsForRoute(routeId, tripType, "notify_started");
            List<Long> fresh = filterUnnotified("push:sent:started:" + tripId + ":", studentIds, TRIP_DEDUP_TTL);
            if (fresh.isEmpty()) {
                return;
            }

            Map<String, List<String>> byLang = groupTokensByLanguage(fresh);
            if (byLang.isEmpty()) {
                return;
            }

            Map<String, String> data = Map.of(
                "type", TYPE_STARTED,
                "tripId", String.valueOf(tripId),
                "routeId", String.valueOf(routeId),
                "tripType", tripType.name()
            );

            for (Map.Entry<String, List<String>> entry : byLang.entrySet()) {
                LocalizedText text = copyForStarted(entry.getKey(), routeName, busNumber);
                PushMessage message = new PushMessage(
                    TYPE_STARTED,
                    text.title(),
                    text.body(),
                    data,
                    PushMessage.CHANNEL_BUS_UPDATES
                );
                dispatchAndRecord(entry.getValue(), message);
            }
        });
    }

    public void checkAndNotifyNearStop(
        Trip trip,
        List<RouteStop> routeStops,
        Set<Long> arrivedIds,
        double lat,
        double lon,
        double speedKmh
    ) {
        if (routeStops == null || routeStops.isEmpty()) {
            return;
        }

        Set<Long> safeArrived = arrivedIds != null ? arrivedIds : Set.of();
        int nextIdx = 0;
        for (int i = routeStops.size() - 1; i >= 0; i--) {
            if (safeArrived.contains(routeStops.get(i).getStop().getId())) {
                nextIdx = i + 1;
                break;
            }
        }
        if (nextIdx >= routeStops.size()) {
            return;
        }

        List<RouteStop> upcoming = routeStops.subList(nextIdx, Math.min(nextIdx + NEAR_STOP_LOOKAHEAD, routeStops.size()));
        List<NearStopCandidate> candidates = new ArrayList<>();
        double effectiveSpeedKmh = Math.max(20.0, speedKmh);

        for (RouteStop rs : upcoming) {
            Long stopId = rs.getStop().getId();
            if (safeArrived.contains(stopId)) {
                continue;
            }
            double distanceMeters = LocationService.distanceMeters(
                lat, lon, rs.getStop().getLatitude(), rs.getStop().getLongitude()
            );
            double etaMinutes = (distanceMeters / 1000.0) / effectiveSpeedKmh * 60.0;
            if (distanceMeters <= nearDistanceMeters || etaMinutes <= nearEtaMinutes) {
                candidates.add(new NearStopCandidate(
                    stopId,
                    rs.getStop().getName(),
                    (int) Math.max(1, Math.round(etaMinutes))
                ));
            }
        }

        if (candidates.isEmpty()) {
            return;
        }

        Long tripId = trip.getId();
        Long routeId = trip.getRoute().getId();
        Trip.TripType tripType = trip.getTripType();
        String routeName = trip.getRoute().getName() != null ? trip.getRoute().getName() : "";
        String busNumber = trip.getRoute().getBus() != null ? trip.getRoute().getBus().getBusNumber() : "";

        runAfterCommit(() -> {
            Set<Long> watchedStopIds = getWatchedNearStopIds(routeId, tripType);
            if (watchedStopIds.isEmpty()) {
                return;
            }

            for (NearStopCandidate candidate : candidates) {
                if (!watchedStopIds.contains(candidate.stopId())) {
                    continue;
                }
                if (!markOnce("push:near_done:" + tripId + ":" + candidate.stopId(), TRIP_DEDUP_TTL)) {
                    continue;
                }

                List<Long> studentIds = findEligibleStudentsForStop(routeId, candidate.stopId(), tripType);
                List<Long> fresh = filterUnnotified("push:sent:near:" + tripId + ":", studentIds, TRIP_DEDUP_TTL);
                if (fresh.isEmpty()) {
                    continue;
                }

                Map<String, List<String>> byLang = groupTokensByLanguage(fresh);
                if (byLang.isEmpty()) {
                    continue;
                }

                Map<String, String> data = Map.of(
                    "type", TYPE_NEAR,
                    "tripId", String.valueOf(tripId),
                    "routeId", String.valueOf(routeId),
                    "stopId", String.valueOf(candidate.stopId()),
                    "routeName", routeName,
                    "tripType", tripType.name()
                );

                for (Map.Entry<String, List<String>> entry : byLang.entrySet()) {
                    LocalizedText text = copyForNear(entry.getKey(), candidate.stopName(), busNumber, candidate.etaMinutes());
                    PushMessage message = new PushMessage(
                        TYPE_NEAR,
                        text.title(),
                        text.body(),
                        data,
                        PushMessage.CHANNEL_BUS_UPDATES
                    );
                    dispatchAndRecord(entry.getValue(), message);
                }
            }
        });
    }

    public void notifyBusNotRunning(Long routeId, LocalDate alertDate, Trip.TripType tripType, String routeName, String busNumber) {
        runAfterCommit(() -> {
            List<Long> studentIds = findEligibleStudentsForRoute(routeId, tripType, "notify_not_running");
            String prefix = "push:sent:not_running:" + routeId + ":" + alertDate + ":" + tripType.name() + ":";
            List<Long> fresh = filterUnnotified(prefix, studentIds, NOT_RUNNING_DEDUP_TTL);
            if (fresh.isEmpty()) {
                return;
            }

            Map<String, List<String>> byLang = groupTokensByLanguage(fresh);
            if (byLang.isEmpty()) {
                return;
            }

            Map<String, String> data = Map.of(
                "type", TYPE_NOT_RUNNING,
                "routeId", String.valueOf(routeId),
                "alertDate", alertDate.toString(),
                "tripType", tripType.name()
            );

            for (Map.Entry<String, List<String>> entry : byLang.entrySet()) {
                LocalizedText text = copyForNotRunning(entry.getKey(), routeName, busNumber);
                PushMessage message = new PushMessage(
                    TYPE_NOT_RUNNING,
                    text.title(),
                    text.body(),
                    data,
                    PushMessage.CHANNEL_BUS_UPDATES
                );
                dispatchAndRecord(entry.getValue(), message);
            }
        });
    }

    public void notifyAnnouncement(
            Long announcementId,
            Long collegeId,
            Long routeId,
            String titleEn,
            String bodyEn,
            String titleTa,
            String bodyTa
    ) {
        runAfterCommit(() -> {
            if (!markOnce("push:announcement:" + announcementId, ANNOUNCEMENT_DEDUP_TTL)) {
                return;
            }
            List<Long> studentIds = findEligibleStudentsForAnnouncement(collegeId, routeId);
            if (studentIds.isEmpty()) {
                return;
            }
            Map<String, List<String>> byLang = groupTokensByLanguage(studentIds);
            if (byLang.isEmpty()) {
                return;
            }
            Map<String, String> data = Map.of(
                "type", TYPE_ANNOUNCEMENT,
                "announcementId", String.valueOf(announcementId)
            );
            for (Map.Entry<String, List<String>> entry : byLang.entrySet()) {
                boolean tamil = LANG_TAMIL.equals(entry.getKey());
                String title = (tamil && titleTa != null && !titleTa.isBlank()) ? titleTa : titleEn;
                String body = (tamil && bodyTa != null && !bodyTa.isBlank()) ? bodyTa : bodyEn;
                PushMessage message = new PushMessage(
                    TYPE_ANNOUNCEMENT,
                    title,
                    body,
                    data,
                    PushMessage.CHANNEL_BUS_UPDATES
                );
                dispatchAndRecord(entry.getValue(), message);
            }
        });
    }

    @SuppressWarnings("unchecked")
    private List<Long> findEligibleStudentsForAnnouncement(Long collegeId, Long routeId) {
        if (routeId == null) {
            List<Number> rows = entityManager.createNativeQuery(
                "SELECT s.id FROM student s " +
                "WHERE s.college_id = :cid AND s.active = TRUE AND s.notify_announcements = TRUE"
            )
            .setParameter("cid", collegeId)
            .getResultList();
            return rows.stream().map(Number::longValue).toList();
        }
        List<Number> rows = entityManager.createNativeQuery(
            "SELECT DISTINCT s.id FROM student s " +
            "JOIN student_route_pref p ON p.student_id = s.id " +
            "WHERE s.college_id = :cid AND s.active = TRUE AND s.notify_announcements = TRUE AND p.route_id = :rid"
        )
        .setParameter("cid", collegeId)
        .setParameter("rid", routeId)
        .getResultList();
        return rows.stream().map(Number::longValue).toList();
    }

    @Transactional
    public void registerOrRefreshAdminToken(
        Long adminId,
        String token,
        DeviceToken.Platform platform,
        String appVersion,
        String language
    ) {
        enforceTokenRateLimit(adminId, "rl:admin_device_token:");

        Admin admin = adminRepository.findById(adminId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin not found"));

        String trimmedToken = token.trim();
        String normalizedLanguage = normalizeLanguage(language);
        AdminDeviceToken entity = adminDeviceTokenRepository.findByToken(trimmedToken).orElseGet(AdminDeviceToken::new);
        if (entity.getAdmin() != null && !entity.getAdmin().getId().equals(adminId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Device token is already registered to another admin");
        }
        entity.setAdmin(admin);
        entity.setToken(trimmedToken);
        entity.setPlatform(platform);
        entity.setAppVersion(appVersion != null && !appVersion.isBlank() ? appVersion.trim() : null);
        entity.setLanguage(normalizedLanguage);
        entity.setLastSeenAt(OffsetDateTime.now());
        adminDeviceTokenRepository.save(entity);
    }

    @Transactional
    public void deleteAdminToken(Long adminId, String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        adminDeviceTokenRepository.deleteByAdminIdAndToken(adminId, token.trim());
    }

    public void notifyAdminsBusNotRunning(
        Long collegeId,
        Long routeId,
        LocalDate alertDate,
        Trip.TripType tripType,
        String routeName,
        String busNumber
    ) {
        if (collegeId == null) {
            return;
        }
        runAfterCommit(() -> {
            if (!markOnce("push:admin:not_running:" + routeId + ":" + alertDate + ":" + tripType.name(), NOT_RUNNING_DEDUP_TTL)) {
                return;
            }
            Map<String, List<String>> byLang = groupAdminTokensByLanguage(collegeId);
            if (byLang.isEmpty()) {
                return;
            }
            Map<String, String> data = Map.of(
                "type", TYPE_ADMIN_NOT_RUNNING,
                "routeId", String.valueOf(routeId),
                "alertDate", alertDate.toString(),
                "tripType", tripType.name()
            );
            String label = busNumber != null && !busNumber.isBlank() ? "Bus " + busNumber : routeName;
            for (Map.Entry<String, List<String>> entry : byLang.entrySet()) {
                LocalizedText text = LANG_TAMIL.equalsIgnoreCase(entry.getKey())
                    ? new LocalizedText(
                        "பேருந்து தொடங்கவில்லை",
                        label + " (" + routeName + " - " + tripType.name() + ") தொடங்கவில்லை."
                    )
                    : new LocalizedText(
                        "Bus not running alert",
                        label + " (" + routeName + " - " + tripType.name() + ") has not started."
                    );
                PushMessage message = new PushMessage(
                    TYPE_ADMIN_NOT_RUNNING,
                    text.title(),
                    text.body(),
                    data,
                    PushMessage.CHANNEL_BUS_UPDATES
                );
                dispatchAndRecordAdmin(entry.getValue(), message);
            }
        });
    }

    public void notifyAdminsStudentRequest(
        Long collegeId,
        Long requestId,
        Long routeId,
        Trip.TripType tripType,
        String routeName,
        String studentName,
        long routeRequestCount
    ) {
        if (collegeId == null) {
            return;
        }
        runAfterCommit(() -> {
            if (!markOnce("push:admin:request:" + requestId, TRIP_DEDUP_TTL)) {
                return;
            }
            Map<String, List<String>> byLang = groupAdminTokensByLanguage(collegeId);
            if (byLang.isEmpty()) {
                return;
            }
            Map<String, String> data = Map.of(
                "type", TYPE_ADMIN_REQUEST,
                "requestId", String.valueOf(requestId),
                "routeId", String.valueOf(routeId),
                "tripType", tripType.name(),
                "requestCount", String.valueOf(routeRequestCount)
            );
            String who = (studentName != null && !studentName.isBlank()) ? studentName : "A student";
            for (Map.Entry<String, List<String>> entry : byLang.entrySet()) {
                LocalizedText text = LANG_TAMIL.equalsIgnoreCase(entry.getKey())
                    ? new LocalizedText(
                        "புதிய மாணவர் கோரிக்கை",
                        routeName + " (" + tripType.name() + ") - " + who + " (மொத்தம் " + routeRequestCount + ")."
                    )
                    : new LocalizedText(
                        "New student bus request",
                        who + " requested " + routeName + " (" + tripType.name() + "). Total today: " + routeRequestCount + "."
                    );
                PushMessage message = new PushMessage(
                    TYPE_ADMIN_REQUEST,
                    text.title(),
                    text.body(),
                    data,
                    PushMessage.CHANNEL_BUS_UPDATES
                );
                dispatchAndRecordAdmin(entry.getValue(), message);
            }
        });
    }

    private Map<String, List<String>> groupAdminTokensByLanguage(Long collegeId) {
        List<DeviceTokenRepository.TokenLanguageProjection> rows =
            adminDeviceTokenRepository.findActiveTokensForCollegeOrOwner(collegeId);
        Map<String, List<String>> grouped = new LinkedHashMap<>();
        for (DeviceTokenRepository.TokenLanguageProjection row : rows) {
            String lang = normalizeLanguage(row.getLanguage());
            grouped.computeIfAbsent(lang, k -> new ArrayList<>()).add(row.getToken());
        }
        return grouped;
    }

    private void dispatchAndRecordAdmin(List<String> tokens, PushMessage message) {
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
            List<String> invalid = result.invalidTokens();
            requiresNewTx.executeWithoutResult(status -> adminDeviceTokenRepository.deleteByTokenIn(invalid));
            log.info("Removed {} invalid admin FCM device token(s) for type={}",
                invalid.size(), message.type());
        }
    }

    public void sendTestPush(Long studentId) {
        enforceTestPushRateLimit(studentId);
        Map<String, List<String>> byLang = groupTokensByLanguage(List.of(studentId));
        if (byLang.isEmpty()) {
            return;
        }
        Map<String, String> data = Map.of("type", TYPE_TEST);
        for (Map.Entry<String, List<String>> entry : byLang.entrySet()) {
            LocalizedText text = LANG_TAMIL.equals(entry.getKey())
                ? new LocalizedText("சோதனை அறிவிப்பு", "உங்கள் பேருந்து அறிவிப்புகள் செயல்படுகின்றன.")
                : new LocalizedText("Test notification", "Your My College Bus notifications are working.");
            PushMessage message = new PushMessage(
                TYPE_TEST,
                text.title(),
                text.body(),
                data,
                PushMessage.CHANNEL_BUS_UPDATES
            );
            submitAsync(() -> dispatchAndRecord(entry.getValue(), message));
        }
    }

    private void enforceTestPushRateLimit(Long studentId) {
        try {
            String key = "push:test:rate:" + studentId;
            Long count = RedisRateLimits.incrementWithExpiry(redisTemplate, key, Duration.ofHours(1));
            if (count != null && count > 3L) {
                throw new RateLimitExceededException(3600L);
            }
        } catch (RateLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during test push rate-limit check (failing closed): {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service temporarily unavailable. Try again shortly");
        }
    }

    private void runAfterCommit(Runnable task) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    submitAsync(task);
                }
            });
        } else {
            submitAsync(task);
        }
    }

    private void submitAsync(Runnable task) {
        try {
            executor.execute(() -> {
                try {
                    task.run();
                } catch (Exception e) {
                    log.warn("Async push notification task failed: {}", e.getMessage());
                }
            });
        } catch (RejectedExecutionException e) {
            meterRegistry.counter("mybus.push.failed", "reason", "queue_full").increment();
            log.warn("Push notification queue full; dropping notification task");
        }
    }

    private Map<String, List<String>> groupTokensByLanguage(List<Long> studentIds) {
        List<DeviceTokenRepository.TokenLanguageProjection> rows =
            deviceTokenRepository.findTokensWithLanguageByStudentIds(studentIds);
        Map<String, List<String>> grouped = new LinkedHashMap<>();
        for (DeviceTokenRepository.TokenLanguageProjection row : rows) {
            String lang = normalizeLanguage(row.getLanguage());
            grouped.computeIfAbsent(lang, k -> new ArrayList<>()).add(row.getToken());
        }
        return grouped;
    }

    public static String normalizeLanguage(String language) {
        if (language == null || language.isBlank()) {
            return DEFAULT_LANGUAGE;
        }
        return LANG_TAMIL.equalsIgnoreCase(language.trim()) ? LANG_TAMIL : DEFAULT_LANGUAGE;
    }

    public LocalizedText copyForStarted(String lang, String routeName, String busNumber) {
        String label = busNumber != null && !busNumber.isBlank() ? "Bus " + busNumber : routeName;
        if (LANG_TAMIL.equalsIgnoreCase(lang)) {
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
        if (LANG_TAMIL.equalsIgnoreCase(lang)) {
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
        if (LANG_TAMIL.equalsIgnoreCase(lang)) {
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
            List<String> invalid = result.invalidTokens();
            requiresNewTx.executeWithoutResult(status -> deviceTokenRepository.deleteByTokenIn(invalid));
            log.info("Removed {} invalid FCM device token(s) for type={}",
                invalid.size(), message.type());
        }
    }

    private void enforceTokenRateLimit(Long studentId) {
        enforceTokenRateLimit(studentId, "rl:device_token:");
    }

    private void enforceTokenRateLimit(Long userId, String keyPrefix) {
        String key = keyPrefix + userId;
        try {
            Long count = RedisRateLimits.incrementWithExpiry(redisTemplate, key, TOKEN_RATE_WINDOW);
            if (count != null && count > TOKEN_RATE_LIMIT_PER_MINUTE) {
                throw new RateLimitExceededException(TOKEN_RATE_WINDOW.toSeconds());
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
        List<Number> rows = requiresNewTx.execute(status -> entityManager.createNativeQuery(
            "SELECT DISTINCT p.stop_id FROM student_route_pref p "
            + "JOIN student s ON s.id = p.student_id "
            + "WHERE p.route_id = :rid AND p.trip_type = :tt "
            + "AND s.active = true AND s.notify_near = true"
        )
            .setParameter("rid", routeId)
            .setParameter("tt", tripType.name())
            .getResultList());

        Set<Long> ids = new HashSet<>();
        if (rows != null) {
            for (Number n : rows) {
                ids.add(n.longValue());
            }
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
        List<Number> rows = requiresNewTx.execute(status -> entityManager.createNativeQuery(
            "SELECT DISTINCT p.student_id FROM student_route_pref p "
            + "JOIN student s ON s.id = p.student_id "
            + "WHERE p.route_id = :rid AND p.trip_type = :tt "
            + "AND s.active = true AND s." + prefColumn + " = true"
        )
            .setParameter("rid", routeId)
            .setParameter("tt", tripType.name())
            .getResultList());
        return rows != null ? rows.stream().map(Number::longValue).toList() : List.of();
    }

    @SuppressWarnings("unchecked")
    private List<Long> findEligibleStudentsForStop(Long routeId, Long stopId, Trip.TripType tripType) {
        List<Number> rows = requiresNewTx.execute(status -> entityManager.createNativeQuery(
            "SELECT DISTINCT p.student_id FROM student_route_pref p "
            + "JOIN student s ON s.id = p.student_id "
            + "WHERE p.route_id = :rid AND p.stop_id = :sid AND p.trip_type = :tt "
            + "AND s.active = true AND s.notify_near = true"
        )
            .setParameter("rid", routeId)
            .setParameter("sid", stopId)
            .setParameter("tt", tripType.name())
            .getResultList());
        return rows != null ? rows.stream().map(Number::longValue).toList() : List.of();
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

    private record NearStopCandidate(Long stopId, String stopName, int etaMinutes) {}

    public record LocalizedText(String title, String body) {}

    public record NotificationPrefsResponse(
        boolean notifyStarted,
        boolean notifyNear,
        boolean notifyNotRunning,
        boolean notifyAnnouncements
    ) {
        public static NotificationPrefsResponse from(Student s) {
            return new NotificationPrefsResponse(
                s.isNotifyStarted(),
                s.isNotifyNear(),
                s.isNotifyNotRunning(),
                s.isNotifyAnnouncements()
            );
        }
    }

    public record NotificationPrefsPatch(
        Boolean notifyStarted,
        Boolean notifyNear,
        Boolean notifyNotRunning,
        Boolean notifyAnnouncements
    ) {}
}
