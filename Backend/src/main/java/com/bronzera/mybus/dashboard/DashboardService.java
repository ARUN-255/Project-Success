package com.bronzera.mybus.dashboard;

import com.bronzera.mybus.location.LocationPing;
import com.bronzera.mybus.location.LocationRepository;
import com.bronzera.mybus.request.AlertRepository;
import com.bronzera.mybus.route.Route;
import com.bronzera.mybus.route.RouteRepository;
import com.bronzera.mybus.schedule.RunSchedule;
import com.bronzera.mybus.schedule.ScheduleRepository;
import com.bronzera.mybus.trip.Trip;
import com.bronzera.mybus.trip.TripRepository;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class DashboardService {

    private static final Logger log = LoggerFactory.getLogger(DashboardService.class);
    private static final long STALE_AFTER_SECONDS = 20L;

    private final RouteRepository routeRepository;
    private final ScheduleRepository scheduleRepository;
    private final TripRepository tripRepository;
    private final LocationRepository locationRepository;
    private final AlertRepository alertRepository;
    private final StringRedisTemplate redisTemplate;
    private final Clock clock;
    private final Timer liveTimer;

    public DashboardService(
            RouteRepository routeRepository,
            ScheduleRepository scheduleRepository,
            TripRepository tripRepository,
            LocationRepository locationRepository,
            AlertRepository alertRepository,
            StringRedisTemplate redisTemplate,
            Clock clock,
            MeterRegistry meterRegistry
    ) {
        this.routeRepository = routeRepository;
        this.scheduleRepository = scheduleRepository;
        this.tripRepository = tripRepository;
        this.locationRepository = locationRepository;
        this.alertRepository = alertRepository;
        this.redisTemplate = redisTemplate;
        this.clock = clock;
        this.liveTimer = Timer.builder("mybus.dashboard.live")
                .description("Time spent building the live dashboard overview")
                .register(meterRegistry);
    }

    @Transactional(readOnly = true)
    public LiveDashboardResponse getLiveOverview(Long collegeId) {
        return liveTimer.record(() -> computeLiveOverview(collegeId));
    }

    private LiveDashboardResponse computeLiveOverview(Long collegeId) {
        Instant nowInstant = Instant.now(clock);
        LocalDate today = LocalDate.now(clock);
        LocalTime nowTime = LocalTime.now(clock);

        // Query 1: active routes for this college
        List<Route> routes = routeRepository.findByBusCollegeIdAndActiveTrue(collegeId);
        routes.sort(Comparator.comparing(Route::getName, String.CASE_INSENSITIVE_ORDER));

        // Query 2: unresolved alert count
        long openAlerts = alertRepository.countUnresolvedByCollege(collegeId);

        if (routes.isEmpty()) {
            return new LiveDashboardResponse(
                    nowInstant,
                    today,
                    new SummaryCounts(0, 0, 0, 0, 0, openAlerts),
                    List.of()
            );
        }

        List<Long> routeIds = routes.stream().map(Route::getId).toList();

        // Query 3: today's schedules for all active routes in one batch
        Map<Long, RunSchedule> schedulesByRoute = new HashMap<>();
        for (RunSchedule s : scheduleRepository.findByRouteIdInAndRunDate(routeIds, today)) {
            schedulesByRoute.put(s.getRoute().getId(), s);
        }

        // Query 4: active (RUNNING) trips for this college with route, bus, and driver fetched
        Map<Long, Trip> activeTripsByRoute = new HashMap<>();
        List<Trip> runningTrips = tripRepository.findByCollegeIdAndStatusWithDetails(collegeId, Trip.TripStatus.RUNNING);
        for (Trip t : runningTrips) {
            activeTripsByRoute.put(t.getRoute().getId(), t);
        }

        // Latest pings: try Redis first per running trip, batch DB fallback in Query 5 only for misses
        Map<Long, LatestPingInfo> pingsByTrip = new HashMap<>();
        List<Long> redisMissTripIds = new ArrayList<>();
        for (Trip trip : runningTrips) {
            LatestPingInfo fromRedis = readRedisPing(trip.getId(), nowInstant);
            if (fromRedis != null) {
                pingsByTrip.put(trip.getId(), fromRedis);
            } else {
                redisMissTripIds.add(trip.getId());
            }
        }

        if (!redisMissTripIds.isEmpty()) {
            for (LocationPing ping : locationRepository.findLatestByTripIds(redisMissTripIds)) {
                long ageSeconds = Math.max(0L, Duration.between(ping.getRecordedAt().toInstant(), nowInstant).getSeconds());
                boolean stale = ageSeconds > STALE_AFTER_SECONDS;
                Double speedKmh = ping.getSpeed() != null ? ping.getSpeed() : null;
                pingsByTrip.put(
                        ping.getTrip().getId(),
                        new LatestPingInfo(ping.getLatitude(), ping.getLongitude(), speedKmh, ageSeconds, stale)
                );
            }
        }

        int runningCount = 0;
        int signalLostCount = 0;
        int notStartedLateCount = 0;
        int scheduledCount = 0;
        int notRunningTodayCount = 0;

        List<RouteLiveItem> items = new ArrayList<>(routes.size());
        for (Route route : routes) {
            RunSchedule schedule = schedulesByRoute.get(route.getId());
            Trip activeTrip = activeTripsByRoute.get(route.getId());
            LatestPingInfo latestPing = activeTrip != null ? pingsByTrip.get(activeTrip.getId()) : null;

            RouteStatus status = computeStatus(schedule, activeTrip, latestPing, nowTime);
            switch (status) {
                case RUNNING -> runningCount++;
                case SIGNAL_LOST -> signalLostCount++;
                case NOT_STARTED_LATE -> notStartedLateCount++;
                case SCHEDULED -> scheduledCount++;
                case NOT_RUNNING_TODAY -> notRunningTodayCount++;
            }

            ScheduleInfo scheduleInfo = schedule == null ? null : new ScheduleInfo(
                    schedule.isRunning(),
                    schedule.getMorningStart(),
                    schedule.getMorningEnd(),
                    schedule.getEveningStart(),
                    schedule.getEveningEnd(),
                    schedule.getNote()
            );

            ActiveTripInfo activeTripInfo = activeTrip == null ? null : new ActiveTripInfo(
                    activeTrip.getId(),
                    activeTrip.getTripType(),
                    activeTrip.getDriver() != null ? activeTrip.getDriver().getName() : null,
                    activeTrip.getStartedAt()
            );

            items.add(new RouteLiveItem(
                    route.getId(),
                    route.getName(),
                    route.getBus() != null ? route.getBus().getBusNumber() : null,
                    scheduleInfo,
                    activeTripInfo,
                    latestPing,
                    status
            ));
        }

        return new LiveDashboardResponse(
                nowInstant,
                today,
                new SummaryCounts(runningCount, signalLostCount, notStartedLateCount, scheduledCount, notRunningTodayCount, openAlerts),
                items
        );
    }

    private RouteStatus computeStatus(RunSchedule schedule, Trip activeTrip, LatestPingInfo latestPing, LocalTime nowTime) {
        if (activeTrip != null) {
            if (latestPing == null || latestPing.stale()) {
                return RouteStatus.SIGNAL_LOST;
            }
            return RouteStatus.RUNNING;
        }
        if (schedule == null || !schedule.isRunning()) {
            return RouteStatus.NOT_RUNNING_TODAY;
        }
        boolean morningLate = isWindowLate(schedule.getMorningStart(), schedule.getMorningEnd(), nowTime);
        boolean eveningLate = isWindowLate(schedule.getEveningStart(), schedule.getEveningEnd(), nowTime);
        if (morningLate || eveningLate) {
            return RouteStatus.NOT_STARTED_LATE;
        }
        return RouteStatus.SCHEDULED;
    }

    private boolean isWindowLate(LocalTime start, LocalTime end, LocalTime now) {
        if (start == null) {
            return false;
        }
        if (now.isBefore(start)) {
            return false;
        }
        return end == null || !now.isAfter(end);
    }

    private LatestPingInfo readRedisPing(Long tripId, Instant nowInstant) {
        try {
            Map<Object, Object> hash = redisTemplate.opsForHash().entries("trip:" + tripId + ":live");
            if (hash == null || hash.isEmpty()) {
                return null;
            }
            String tsStr = hash.get("ts") != null ? hash.get("ts").toString() : null;
            String latStr = hash.get("lat") != null ? hash.get("lat").toString() : null;
            String lonStr = hash.get("lon") != null ? hash.get("lon").toString() : null;
            if (tsStr == null || latStr == null || lonStr == null) {
                return null;
            }
            Instant recordedAt = Instant.parse(tsStr);
            double lat = Double.parseDouble(latStr);
            double lon = Double.parseDouble(lonStr);
            Double speed = null;
            if (hash.get("speed") != null && !hash.get("speed").toString().isBlank()) {
                speed = Double.parseDouble(hash.get("speed").toString());
            }
            long ageSeconds = Math.max(0L, Duration.between(recordedAt, nowInstant).getSeconds());
            boolean stale = ageSeconds > STALE_AFTER_SECONDS;
            return new LatestPingInfo(lat, lon, speed, ageSeconds, stale);
        } catch (Exception e) {
            log.debug("Could not read Redis live hash for trip {}: {}", tripId, e.getMessage());
            return null;
        }
    }

    public enum RouteStatus {
        RUNNING,
        SIGNAL_LOST,
        NOT_STARTED_LATE,
        SCHEDULED,
        NOT_RUNNING_TODAY
    }

    public record ScheduleInfo(
            boolean running,
            LocalTime morningStart,
            LocalTime morningEnd,
            LocalTime eveningStart,
            LocalTime eveningEnd,
            String note
    ) {}

    public record ActiveTripInfo(
            Long id,
            Trip.TripType tripType,
            String driverName,
            OffsetDateTime startedAt
    ) {}

    public record LatestPingInfo(
            double lat,
            double lon,
            Double speedKmh,
            long ageSeconds,
            boolean stale
    ) {}

    public record RouteLiveItem(
            Long routeId,
            String routeName,
            String busNumber,
            ScheduleInfo schedule,
            ActiveTripInfo activeTrip,
            LatestPingInfo latestPing,
            RouteStatus status
    ) {}

    public record SummaryCounts(
            int running,
            int signalLost,
            int notStartedLate,
            int scheduled,
            int notRunningToday,
            long openAlerts
    ) {}

    public record LiveDashboardResponse(
            Instant generatedAt,
            LocalDate date,
            SummaryCounts summary,
            List<RouteLiveItem> routes
    ) {}
}
