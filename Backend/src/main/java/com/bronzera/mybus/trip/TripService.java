package com.bronzera.mybus.trip;

import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.driver.Driver;
import com.bronzera.mybus.driver.DriverRepository;
import com.bronzera.mybus.request.Alert;
import com.bronzera.mybus.push.PushNotificationService;
import com.bronzera.mybus.request.AlertRepository;
import com.bronzera.mybus.route.Route;
import com.bronzera.mybus.route.RouteRepository;
import com.bronzera.mybus.schedule.RunSchedule;
import com.bronzera.mybus.schedule.ScheduleRepository;
import com.bronzera.mybus.schedule.ScheduleService;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

@Service
public class TripService {

    private static final Logger log = LoggerFactory.getLogger(TripService.class);
    private static final int MAX_HISTORY_PAGE_SIZE = 100;
    private final AlertRepository alertRepository;

    private final TripRepository tripRepository;
    private final RouteRepository routeRepository;
    private final DriverRepository driverRepository;
    private final ScheduleRepository scheduleRepository;
    private final ScheduleService scheduleService;
    private final StringRedisTemplate redisTemplate;
    private final Clock clock;
    private final MeterRegistry meterRegistry;
    private final PushNotificationService pushNotificationService;
    private final TransactionTemplate transactionTemplate;

    public TripService(
        TripRepository tripRepository,
        RouteRepository routeRepository,
        DriverRepository driverRepository,
        ScheduleRepository scheduleRepository,
        ScheduleService scheduleService,
        StringRedisTemplate redisTemplate,
        AlertRepository alertRepository,
        Clock clock,
        MeterRegistry meterRegistry,
        PushNotificationService pushNotificationService,
        PlatformTransactionManager transactionManager
    ) {
        this.tripRepository = tripRepository;
        this.routeRepository = routeRepository;
        this.driverRepository = driverRepository;
        this.scheduleRepository = scheduleRepository;
        this.scheduleService = scheduleService;
        this.redisTemplate = redisTemplate;
        this.alertRepository = alertRepository;
        this.clock = clock;
        this.meterRegistry = meterRegistry;
        this.pushNotificationService = pushNotificationService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        Gauge.builder("mybus.trips.active", tripRepository, r -> r.countByStatus(Trip.TripStatus.RUNNING))
                .description("Number of currently running trips")
                .register(meterRegistry);
    }

    public TripResponse startTrip(Long routeId, Long driverId, String deviceId) {
        try {
            return transactionTemplate.execute(txStatus -> startTripInTransaction(routeId, driverId, deviceId));
        } catch (DataIntegrityViolationException e) {
            TripResponse conflict = transactionTemplate.execute(txStatus ->
                    tripRepository.findByRouteIdAndStatus(routeId, Trip.TripStatus.RUNNING)
                            .filter(t -> t.getDriver() != null && t.getDriver().getId().equals(driverId))
                            .map(TripResponse::from)
                            .orElse(null)
            );
            if (conflict != null) {
                return conflict;
            }
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A trip is already running on this route.");
        }
    }

    private TripResponse startTripInTransaction(Long routeId, Long driverId, String deviceId) {
        Driver driver = driverRepository.findById(driverId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Driver not found"));

        if (!driver.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Driver account is disabled");
        }

        if (driver.getActiveDeviceId() != null && !driver.getActiveDeviceId().equals(deviceId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Driver is active on another device");
        }

        Optional<Trip> existing = tripRepository.findByRouteIdAndStatus(routeId, Trip.TripStatus.RUNNING);
        if (existing.isPresent() && existing.get().getDriver() != null && existing.get().getDriver().getId().equals(driverId)) {
            return TripResponse.from(existing.get());
        }

        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));

        if (!route.getBus().getCollege().getId().equals(driver.getCollege().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Driver does not belong to this college");
        }

        LocalDate today = LocalDate.now(clock);
        LocalTime now = LocalTime.now(clock);

        RunSchedule schedule = scheduleRepository.findByRouteIdAndRunDate(routeId, today)
                .filter(RunSchedule::isRunning)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "Route is not scheduled to run today"));

        Trip.TripType tripType = detectTripType(schedule, now);
        if (tripType == null || !scheduleService.isInsideActiveWindow(routeId, today, now, tripType.name())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Trip cannot start outside the scheduled run window");
        }

        if (tripRepository.findByRouteIdAndStatus(routeId, Trip.TripStatus.RUNNING).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A trip is already running on this route.");
        }
        if (tripRepository.findByDriverIdAndStatus(driverId, Trip.TripStatus.RUNNING).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Driver already has another running trip");
        }

        Trip trip = new Trip();
        trip.setRoute(route);
        trip.setDriver(driver);
        trip.setTripType(tripType);
        trip.setStatus(Trip.TripStatus.RUNNING);
        trip.setStartedAt(OffsetDateTime.now(clock));

        Trip saved = tripRepository.saveAndFlush(trip);
        meterRegistry.counter("mybus.trips.started", "reason", "driver").increment();
        alertRepository.resolveBusNotRunning(routeId, today, tripType, Alert.AlertType.BUS_NOT_RUNNING);
        try {
            String busNumber = route.getBus() != null ? route.getBus().getBusNumber() : "";
            pushNotificationService.notifyTripStarted(saved.getId(), routeId, tripType, route.getName(), busNumber);
        } catch (Exception e) {
            log.warn("Push notification failed on trip start {}: {}", saved.getId(), e.getMessage());
        }
        return TripResponse.from(saved);
    }

    @Transactional
    public TripResponse endTrip(Long tripId, AuthUser user) {
        Trip trip = tripRepository.findById(tripId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Trip not found"));
        user.assertCollegeAccess(trip.getRoute().getBus().getCollege().getId());

        if (trip.getStatus() != Trip.TripStatus.RUNNING) {
            return TripResponse.from(trip);
        }

        boolean isAdmin = user.isAdminOrOwner();
        boolean isOwnDriver = trip.getDriver() != null && trip.getDriver().getId().equals(user.id());

        if (!isAdmin && !isOwnDriver) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the trip driver or an admin can end this trip");
        }

        trip.setStatus(Trip.TripStatus.ENDED);
        trip.setEndedAt(OffsetDateTime.now(clock));
        trip.setEndedBy(isAdmin ? Trip.EndedBy.ADMIN : Trip.EndedBy.DRIVER);
        Trip saved = tripRepository.save(trip);
        meterRegistry.counter("mybus.trips.ended", "reason", isAdmin ? "admin" : "driver").increment();
        deleteRedisLive(tripId);
        return TripResponse.from(saved);
    }

    @Transactional
    public void autoEndTrip(Long tripId) {
        autoEndTrip(tripId, "auto");
    }

    @Transactional
    public void autoEndTrip(Long tripId, String reason) {
        Trip trip = tripRepository.findById(tripId).orElse(null);
        if (trip == null || trip.getStatus() != Trip.TripStatus.RUNNING) {
            return;
        }
        trip.setStatus(Trip.TripStatus.AUTO_ENDED);
        trip.setEndedAt(OffsetDateTime.now(clock));
        trip.setEndedBy(Trip.EndedBy.AUTO);
        tripRepository.save(trip);
        meterRegistry.counter("mybus.trips.ended", "reason", reason).increment();
        deleteRedisLive(tripId);

        LocalDate today = LocalDate.now(clock);
        if (alertRepository.existsByRouteIdAndAlertTypeAndAlertDateAndTripType(
            trip.getRoute().getId(), Alert.AlertType.AUTO_ENDED, today, trip.getTripType()
        )) {
            return;
        }

        Alert alert = new Alert();
        alert.setAlertType(Alert.AlertType.AUTO_ENDED);
        alert.setRoute(trip.getRoute());
        alert.setTrip(trip);
        alert.setTripType(trip.getTripType());
        alert.setAlertDate(today);
        try {
            alertRepository.saveAndFlush(alert);
        } catch (DataIntegrityViolationException e) {
            log.debug("Alert already recorded: {}", e.getMessage());
        }
    }

    @Transactional
    public void recordMissedStart(Long routeId, LocalDate alertDate, Trip.TripType tripType) {
        if (alertRepository.existsByRouteIdAndAlertTypeAndAlertDateAndTripType(
            routeId, Alert.AlertType.MISSED_START, alertDate, tripType
        )) {
            return;
        }

        Route route = routeRepository.findById(routeId).orElse(null);
        if (route == null) {
            return;
        }
        Alert alert = new Alert();
        alert.setAlertType(Alert.AlertType.MISSED_START);
        alert.setRoute(route);
        alert.setAlertDate(alertDate);
        alert.setTripType(tripType);
        try {
            alertRepository.saveAndFlush(alert);
            try {
                String busNumber = route.getBus() != null ? route.getBus().getBusNumber() : "";
                pushNotificationService.notifyBusNotRunning(routeId, alertDate, tripType, route.getName(), busNumber);
                Long collegeId = route.getBus() != null && route.getBus().getCollege() != null
                    ? route.getBus().getCollege().getId()
                    : null;
                pushNotificationService.notifyAdminsBusNotRunning(collegeId, routeId, alertDate, tripType, route.getName(), busNumber);
            } catch (Exception e) {
                log.warn("Push notification failed on missed start route {}: {}", routeId, e.getMessage());
            }
        } catch (DataIntegrityViolationException e) {
            log.debug("Missed-start alert already recorded: {}", e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public TripResponse getActiveTrip(Long routeId, AuthUser user) {
        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        user.assertCollegeAccess(route.getBus().getCollege().getId());
        return tripRepository.findByRouteIdAndStatus(routeId, Trip.TripStatus.RUNNING).map(TripResponse::from).orElse(null);
    }

    @Transactional(readOnly = true)
    public TripHistoryPage getTripHistory(
            Long collegeId,
            Long routeId,
            LocalDate from,
            LocalDate to,
            int page,
            int size,
            AuthUser user
    ) {
        if (routeId != null) {
            Route route = routeRepository.findById(routeId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
            user.assertCollegeAccess(route.getBus().getCollege().getId());
            if (!route.getBus().getCollege().getId().equals(collegeId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Route does not belong to this college");
            }
        }

        LocalDate today = LocalDate.now(clock);
        LocalDate effectiveTo = to != null ? to : today;
        LocalDate effectiveFrom = from != null ? from : effectiveTo.minusDays(6);
        if (effectiveFrom.isAfter(effectiveTo)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "'from' date must not be after 'to' date");
        }
        if (size < 1 || size > MAX_HISTORY_PAGE_SIZE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "size must be between 1 and " + MAX_HISTORY_PAGE_SIZE);
        }
        if (page < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "page must be >= 0");
        }

        OffsetDateTime fromTs = effectiveFrom.atStartOfDay().atOffset(ZoneOffset.UTC);
        OffsetDateTime toTs = effectiveTo.plusDays(1).atStartOfDay().atOffset(ZoneOffset.UTC);
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "startedAt"));

        Page<Trip> tripPage = tripRepository.findHistoryByCollege(collegeId, routeId, fromTs, toTs, pageable);
        List<TripHistoryItem> content = tripPage.getContent().stream().map(TripHistoryItem::from).toList();
        return new TripHistoryPage(
                content,
                tripPage.getNumber(),
                tripPage.getSize(),
                tripPage.getTotalElements(),
                tripPage.getTotalPages()
        );
    }

    private Trip.TripType detectTripType(RunSchedule s, LocalTime now) {
        if (s.getMorningStart() != null && s.getMorningEnd() != null && !now.isBefore(s.getMorningStart()) && !now.isAfter(s.getMorningEnd())) {
            return Trip.TripType.MORNING;
        }
        if (s.getEveningStart() != null && s.getEveningEnd() != null && !now.isBefore(s.getEveningStart()) && !now.isAfter(s.getEveningEnd())) {
            return Trip.TripType.EVENING;
        }
        return null;
    }

    public Trip.TripType detectCurrentOrNextTripType(Long routeId) {
        LocalDate today = LocalDate.now(clock);
        LocalTime now = LocalTime.now(clock);
        RunSchedule s = scheduleRepository.findByRouteIdAndRunDate(routeId, today)
                .filter(RunSchedule::isRunning).orElse(null);
        if (s == null) {
            return null;
        }
        Trip.TripType open = detectTripType(s, now);
        if (open != null) return open;
        if (s.getMorningEnd() != null && !now.isAfter(s.getMorningEnd())) return Trip.TripType.MORNING;
        if (s.getEveningEnd() != null) return Trip.TripType.EVENING;
        return null;
    }

    private void deleteRedisLive(Long tripId) {
        try {
            redisTemplate.delete("trip:" + tripId + ":live");
        } catch (Exception e) {
            log.warn("Could not delete Redis live key for trip {}: {}", tripId, e.getMessage());
        }
    }

    public record TripHistoryItem(
        Long tripId,
        Long routeId,
        String routeName,
        String busNumber,
        String driverName,
        Trip.TripType tripType,
        Trip.TripStatus status,
        OffsetDateTime startedAt,
        OffsetDateTime endedAt,
        Trip.EndedBy endedBy,
        Long durationMinutes
    ) {
        public static TripHistoryItem from(Trip t) {
            Long durationMinutes = null;
            if (t.getStartedAt() != null && t.getEndedAt() != null) {
                durationMinutes = Math.max(0L, Duration.between(t.getStartedAt(), t.getEndedAt()).toMinutes());
            }
            return new TripHistoryItem(
                t.getId(),
                t.getRoute().getId(),
                t.getRoute().getName(),
                t.getRoute().getBus() != null ? t.getRoute().getBus().getBusNumber() : null,
                t.getDriver() != null ? t.getDriver().getName() : null,
                t.getTripType(),
                t.getStatus(),
                t.getStartedAt(),
                t.getEndedAt(),
                t.getEndedBy(),
                durationMinutes
            );
        }
    }

    public record TripHistoryPage(
        List<TripHistoryItem> content,
        int page,
        int size,
        long totalElements,
        int totalPages
    ) {}

    public record TripResponse(
        Long id,
        Long routeId,
        Long driverId,
        Trip.TripType tripType,
        Trip.TripStatus status,
        OffsetDateTime startedAt,
        OffsetDateTime endedAt,
        Trip.EndedBy endedBy
    ) {
        public static TripResponse from(Trip t) {
            return new TripResponse(
                t.getId(),
                t.getRoute().getId(),
                t.getDriver() != null ? t.getDriver().getId() : null,
                t.getTripType(),
                t.getStatus(),
                t.getStartedAt(),
                t.getEndedAt(),
                t.getEndedBy()
            );
        }
    }
}