package com.bronzera.mybus.location;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;

class LocationRetentionIntegrationTest extends IntegrationTestBase {

    @Autowired
    private LocationRetentionJob retentionJob;

    @Autowired
    private MeterRegistry meterRegistry;

    @Test
    void deletesOnlyOldNonRunningTripPingsAndIsIdempotent() {
        Long collegeId = testData.createCollege("Retention College", "ret.edu");
        Long busId = testData.createBus(collegeId, "R1");
        Long bus2Id = testData.createBus(collegeId, "R2");
        Long routeId = testData.createRoute(busId, "Route 1");
        Long route2Id = testData.createRoute(bus2Id, "Route 2");
        Long driverId = testData.createDriver(collegeId, "drv-ret", "drv@ret.edu", "dev-1");
        Long driver2Id = testData.createDriver(collegeId, "drv-ret2", "drv2@ret.edu", "dev-2");

        Long endedTripId = jdbcTemplate.queryForObject(
                "INSERT INTO trip (route_id, driver_id, trip_type, status, started_at, ended_at, ended_by) " +
                "VALUES (?, ?, ?, 'ENDED', ?, ?, 'DRIVER') RETURNING id",
                Long.class, routeId, driverId, Trip.TripType.MORNING.name(),
                Timestamp.from(testClock.instant().minus(40, ChronoUnit.DAYS)),
                Timestamp.from(testClock.instant().minus(40, ChronoUnit.DAYS).plus(40, ChronoUnit.MINUTES))
        );
        Long runningTripId = testData.createRunningTrip(
                route2Id, driver2Id, Trip.TripType.MORNING,
                testClock.instant().minus(45, ChronoUnit.DAYS).atOffset(java.time.ZoneOffset.UTC)
        );

        Instant now = testClock.instant();
        insertPing(endedTripId, now.minus(40, ChronoUnit.DAYS), 13.0, 80.0);
        insertPing(endedTripId, now.minus(31, ChronoUnit.DAYS), 13.01, 80.01);
        insertPing(endedTripId, now.minus(5, ChronoUnit.DAYS), 13.02, 80.02);
        insertPing(runningTripId, now.minus(45, ChronoUnit.DAYS), 13.03, 80.03);

        double beforeMetric = meterRegistry.counter("mybus.retention.deleted").count();

        long firstDeleted = retentionJob.deleteOldPings();
        assertEquals(2L, firstDeleted);
        assertEquals(2, countPings());
        assertEquals(1, countPingsForTrip(endedTripId));
        assertEquals(1, countPingsForTrip(runningTripId));
        assertEquals(beforeMetric + 2.0, meterRegistry.counter("mybus.retention.deleted").count(), 0.001);

        long secondDeleted = retentionJob.deleteOldPings();
        assertEquals(0L, secondDeleted);
        assertEquals(2, countPings());
    }

    private void insertPing(Long tripId, Instant recordedAt, double lat, double lon) {
        jdbcTemplate.update(
                "INSERT INTO location_ping (trip_id, recorded_at, latitude, longitude, source) " +
                "VALUES (?, ?, ?, ?, 'DRIVER')",
                tripId, Timestamp.from(recordedAt), lat, lon
        );
    }

    private int countPings() {
        Integer n = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM location_ping", Integer.class);
        return n != null ? n : 0;
    }

    private int countPingsForTrip(Long tripId) {
        Integer n = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM location_ping WHERE trip_id = ?", Integer.class, tripId);
        return n != null ? n : 0;
    }
}
