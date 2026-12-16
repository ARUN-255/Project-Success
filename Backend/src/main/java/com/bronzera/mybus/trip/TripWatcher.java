package com.bronzera.mybus.trip;

import com.bronzera.mybus.schedule.RunSchedule;
import com.bronzera.mybus.schedule.ScheduleRepository;

import jakarta.persistence.EntityManager;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;

@Component
public class TripWatcher {

    private static final Logger log = LoggerFactory.getLogger(TripWatcher.class);
    private static final long NO_PING_LIMIT_MS = 5 * 60_000L;

    private final TripRepository tripRepository;
    private final TripService tripService;
    private final ScheduleRepository scheduleRepository;
    private final EntityManager entityManager;
    private final StringRedisTemplate redisTemplate;
    private final Clock clock;
    private final long autoEndMinutes;
    private final long maxLateMinutes;

    public TripWatcher(
        TripRepository tripRepository,
        TripService tripService,
        ScheduleRepository scheduleRepository,
        EntityManager entityManager,
        StringRedisTemplate redisTemplate,
        Clock clock,
        @Value("${app.trip.auto-end-minutes:5}") long autoEndMinutes,
        @Value("${app.trip.max-late-minutes:60}") long maxLateMinutes
    ) {
        this.tripRepository = tripRepository;
        this.tripService = tripService;
        this.scheduleRepository = scheduleRepository;
        this.entityManager = entityManager;
        this.redisTemplate = redisTemplate;
        this.clock = clock;
        this.autoEndMinutes = autoEndMinutes;
        this.maxLateMinutes = maxLateMinutes;
    }

    @Scheduled(fixedDelay = 30000)
    public void watchTrips() {
        LocalDate today = LocalDate.now(clock);
        LocalTime now = LocalTime.now(clock);

        checkAutoEnd(today, now);
        checkMissedStarts(today, now);
    }

    private void checkAutoEnd(LocalDate today, LocalTime now) {
        OffsetDateTime todayStart = today.atStartOfDay(clock.getZone()).toOffsetDateTime();
        LocalDateTime nowDateTime = LocalDateTime.of(today, now);

        List<Trip> runningTrips = tripRepository.findByStatusWithRouteAndBus(Trip.TripStatus.RUNNING);
        for (Trip trip : runningTrips) {
            try {
                if (trip.getStartedAt() != null && trip.getStartedAt().isBefore(todayStart)) {
                    log.info("Auto-ending trip {} reason=started_before_today", trip.getId());
                    tripService.autoEndTrip(trip.getId(), "started_before_today");
                    continue;
                }

                String field = trip.getTripType() == Trip.TripType.EVENING ? "eveningTime" : "morningTime";
                LocalTime lastStopTime = entityManager.createQuery(
                    "SELECT MAX(rs." + field + ") FROM RouteStop rs WHERE rs.route.id = :routeId AND rs.tripType = :tripType", LocalTime.class)
                    .setParameter("routeId", trip.getRoute().getId())
                    .setParameter("tripType", trip.getTripType())
                    .getSingleResult();

                if (lastStopTime != null) {
                    LocalDate tripDate = trip.getStartedAt() != null
                        ? trip.getStartedAt().atZoneSameInstant(clock.getZone()).toLocalDate()
                        : today;
                    LocalDateTime lastStopDateTime = LocalDateTime.of(tripDate, lastStopTime);
                    LocalDateTime hardCapAt = lastStopDateTime.plusMinutes(maxLateMinutes);
                    LocalDateTime softAutoEndAt = lastStopDateTime.plusMinutes(autoEndMinutes);

                    if (nowDateTime.isAfter(hardCapAt)) {
                        log.info("Auto-ending trip {} reason=hard_cap", trip.getId());
                        tripService.autoEndTrip(trip.getId(), "auto_hard_cap");
                        continue;
                    }

                    if (nowDateTime.isAfter(softAutoEndAt)) {
                        boolean shouldEnd = false;
                        String reason = "no_ping";
                        try {
                            Object tsObj = redisTemplate.opsForHash().get("trip:" + trip.getId() + ":live", "ts");
                            if (tsObj == null) {
                                shouldEnd = true;
                            } else {
                                long lastPingMs = Long.parseLong(String.valueOf(tsObj));
                                if (clock.millis() - lastPingMs > NO_PING_LIMIT_MS) {
                                    shouldEnd = true;
                                }
                            }
                        } catch (Exception e) {
                            log.warn("Redis unavailable during auto-end check for trip {}: {}", trip.getId(), e.getMessage());
                            shouldEnd = true;
                            reason = "redis_fallback";
                        }

                        if (shouldEnd) {
                            log.info("Auto-ending trip {} reason={}", trip.getId(), reason);
                            tripService.autoEndTrip(trip.getId(), "auto_" + reason);
                        }
                    }
                }
            } catch (Exception e) {
                log.warn("Auto-end check failed for trip {}: {}", trip.getId(), e.getMessage());
            }
        }
    }

    private void checkMissedStarts(LocalDate today, LocalTime now) {
        OffsetDateTime dayStart = today.atStartOfDay(clock.getZone()).toOffsetDateTime();
        OffsetDateTime dayEnd = dayStart.plusDays(1);

        List<RunSchedule> schedules = scheduleRepository.findByRunDateAndRunningTrue(today);
        for (RunSchedule s : schedules) {
            try {
                Long routeId = s.getRoute().getId();
                if (s.getMorningStart() != null && s.getMorningEnd() != null
                        && now.isAfter(s.getMorningStart().plusMinutes(5))
                        && !now.isAfter(s.getMorningEnd())) {
                    boolean started = tripRepository.existsByRouteIdAndTripTypeAndStartedAtBetween(
                        routeId, Trip.TripType.MORNING, dayStart, dayEnd);
                    if (!started) {
                        tripService.recordMissedStart(routeId, today, Trip.TripType.MORNING);
                    }
                }
                if (s.getEveningStart() != null && s.getEveningEnd() != null
                        && now.isAfter(s.getEveningStart().plusMinutes(5))
                        && !now.isAfter(s.getEveningEnd())) {
                    boolean started = tripRepository.existsByRouteIdAndTripTypeAndStartedAtBetween(
                        routeId, Trip.TripType.EVENING, dayStart, dayEnd);
                    if (!started) {
                        tripService.recordMissedStart(routeId, today, Trip.TripType.EVENING);
                    }
                }
            } catch (Exception e) {
                log.warn("Missed-start check failed for schedule {}: {}", s.getId(), e.getMessage());
            }
        }
    }
}