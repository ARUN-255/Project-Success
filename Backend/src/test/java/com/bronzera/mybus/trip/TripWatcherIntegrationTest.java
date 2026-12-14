package com.bronzera.mybus.trip;

import com.bronzera.mybus.request.Alert;
import com.bronzera.mybus.request.AlertRepository;
import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TripWatcherIntegrationTest extends IntegrationTestBase {

    @Autowired
    private TripWatcher tripWatcher;

    @Autowired
    private TripRepository tripRepository;

    @Autowired
    private AlertRepository alertRepository;

    @Test
    void tripWatcher_autoEndsTripStartedBeforeToday() {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");

        LocalDate today = LocalDate.now(testClock);
        OffsetDateTime yesterdayStart = today.minusDays(1).atTime(8, 0).atZone(testClock.getZone()).toOffsetDateTime();
        Long tripId = testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, yesterdayStart);

        tripWatcher.watchTrips();

        Trip updated = tripRepository.findById(tripId).orElseThrow();
        assertEquals(Trip.TripStatus.AUTO_ENDED, updated.getStatus());
        assertEquals(Trip.EndedBy.AUTO, updated.getEndedBy());
        assertTrue(alertRepository.existsByRouteIdAndAlertTypeAndAlertDateAndTripType(
                routeId, Alert.AlertType.AUTO_ENDED, today, Trip.TripType.MORNING));
    }

    @Test
    void tripWatcher_autoEndsTripPastHardCap() {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Campus", 13.08, 80.27);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 30), LocalTime.of(17, 0));

        LocalDate today = LocalDate.now(testClock);
        OffsetDateTime started = today.atTime(7, 30).atZone(testClock.getZone()).toOffsetDateTime();
        Long tripId = testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, started);

        // Hard cap = lastStop (08:30) + maxLateMinutes (60) = 09:30. Even with fresh ping, 09:35 must auto-end.
        testClock.setDateTime(today, LocalTime.of(9, 35));
        redisTemplate.opsForHash().put("trip:" + tripId + ":live", "ts", String.valueOf(testClock.millis()));

        tripWatcher.watchTrips();

        Trip updated = tripRepository.findById(tripId).orElseThrow();
        assertEquals(Trip.TripStatus.AUTO_ENDED, updated.getStatus());
        assertEquals(Trip.EndedBy.AUTO, updated.getEndedBy());
    }

    @Test
    void tripWatcher_autoEndsTripPastSoftCapWhenNoRecentPing() {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Campus", 13.08, 80.27);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 30), LocalTime.of(17, 0));

        LocalDate today = LocalDate.now(testClock);
        OffsetDateTime started = today.atTime(7, 30).atZone(testClock.getZone()).toOffsetDateTime();
        Long tripId = testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, started);

        // Soft cap = 08:30 + 5 min = 08:35. At 08:36 with no ping in Redis, trip must auto-end.
        testClock.setDateTime(today, LocalTime.of(8, 36));
        tripWatcher.watchTrips();

        Trip updated = tripRepository.findById(tripId).orElseThrow();
        assertEquals(Trip.TripStatus.AUTO_ENDED, updated.getStatus());
    }

    @Test
    void tripWatcher_keepsTripRunningPastSoftCapWhenRecentPingExists() {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Campus", 13.08, 80.27);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 30), LocalTime.of(17, 0));

        LocalDate today = LocalDate.now(testClock);
        OffsetDateTime started = today.atTime(7, 30).atZone(testClock.getZone()).toOffsetDateTime();
        Long tripId = testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, started);

        // At 08:40 (past soft cap 08:35, before hard cap 09:30) with ping 1 minute ago -> stays RUNNING.
        testClock.setDateTime(today, LocalTime.of(8, 40));
        long oneMinAgoMs = testClock.millis() - 60_000L;
        redisTemplate.opsForHash().put("trip:" + tripId + ":live", "ts", String.valueOf(oneMinAgoMs));

        tripWatcher.watchTrips();

        Trip updated = tripRepository.findById(tripId).orElseThrow();
        assertEquals(Trip.TripStatus.RUNNING, updated.getStatus());
    }

    @Test
    void tripWatcher_recordsMissedStartAfterGracePeriod() {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(7, 30), LocalTime.of(9, 0), null, null, true);

        // Morning window starts 07:30, grace period is +5m -> at 07:36 without a trip, MISSED_START alert recorded.
        testClock.setDateTime(today, LocalTime.of(7, 36));
        tripWatcher.watchTrips();

        assertTrue(alertRepository.existsByRouteIdAndAlertTypeAndAlertDateAndTripType(
                routeId, Alert.AlertType.MISSED_START, today, Trip.TripType.MORNING));
    }
}
