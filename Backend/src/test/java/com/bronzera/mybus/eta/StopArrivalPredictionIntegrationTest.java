package com.bronzera.mybus.eta;

import com.bronzera.mybus.location.LocationRetentionJob;
import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class StopArrivalPredictionIntegrationTest extends IntegrationTestBase {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    @Autowired
    private StopArrivalPredictionService predictionService;

    @Autowired
    private LocationRetentionJob retentionJob;

    @Test
    void computesMedianFromSixQualifyingTripsExcludesBadTripsCachesAndEnforcesRetention() throws Exception {
        Long college = testData.createCollege("ETA College", "eta.edu");
        Long student = testData.createStudent(college, "ETA-1", false);
        Long driver = testData.createDriver(college, "drv-eta", "drv@eta.edu", "dev-1");
        Long bus = testData.createBus(college, "BUS-ETA");
        Long route = testData.createRoute(bus, "Route ETA");
        Long stop = testData.createStop(college, "Stop A", 13.0, 80.0);
        Long stopFew = testData.createStop(college, "Stop Few", 13.01, 80.01);

        LocalTime scheduled = LocalTime.of(7, 20);
        testData.addRouteStop(route, stop, Trip.TripType.MORNING, 1, scheduled, LocalTime.of(17, 0));
        testData.addRouteStop(route, stopFew, Trip.TripType.MORNING, 2, LocalTime.of(7, 30), LocalTime.of(17, 10));

        // 6 qualifying trips with delays: 1, 2, 2, 4, 5, 10 minutes -> median = (2+4)/2 = 3 -> 07:23
        int[] delays = {1, 2, 2, 4, 5, 10};
        for (int i = 0; i < delays.length; i++) {
            LocalDate day = LocalDate.now(IST).minusDays(i + 1);
            OffsetDateTime startedAt = day.atTime(7, 0).atZone(IST).toOffsetDateTime();
            OffsetDateTime arrivedAt = day.atTime(scheduled.plusMinutes(delays[i])).atZone(IST).toOffsetDateTime();
            Long tripId = insertTrip(route, driver, Trip.TripType.MORNING, "ENDED", "DRIVER", startedAt);
            insertArrival(tripId, stop, arrivedAt, scheduled);
        }

        // Only 2 samples for stopFew -> must be omitted (< 5)
        for (int i = 0; i < 2; i++) {
            LocalDate day = LocalDate.now(IST).minusDays(i + 1);
            OffsetDateTime startedAt = day.atTime(7, 0).atZone(IST).toOffsetDateTime();
            OffsetDateTime arrivedAt = day.atTime(7, 35).atZone(IST).toOffsetDateTime();
            Long tripId = insertTrip(route, driver, Trip.TripType.MORNING, "ENDED", "DRIVER", startedAt);
            insertArrival(tripId, stopFew, arrivedAt, LocalTime.of(7, 30));
        }

        // AUTO_ENDED trip (extreme 45 min delay) -> must be excluded
        LocalDate autoDay = LocalDate.now(IST).minusDays(10);
        Long autoTrip = insertTrip(route, driver, Trip.TripType.MORNING, "AUTO_ENDED", "AUTO",
                autoDay.atTime(7, 0).atZone(IST).toOffsetDateTime());
        insertArrival(autoTrip, stop, autoDay.atTime(8, 5).atZone(IST).toOffsetDateTime(), scheduled);

        // MISSED_START alert day trip (extreme 40 min delay) -> must be excluded
        LocalDate missedDay = LocalDate.now(IST).minusDays(11);
        jdbcTemplate.update(
                "INSERT INTO alert (route_id, alert_date, trip_type, alert_type, created_at) VALUES (?, ?, 'MORNING', 'MISSED_START', ?)",
                route, missedDay, missedDay.atTime(7, 15).atZone(IST).toOffsetDateTime()
        );
        Long missedTrip = insertTrip(route, driver, Trip.TripType.MORNING, "ENDED", "DRIVER",
                missedDay.atTime(7, 0).atZone(IST).toOffsetDateTime());
        insertArrival(missedTrip, stop, missedDay.atTime(8, 0).atZone(IST).toOffsetDateTime(), scheduled);

        String studentToken = testData.studentToken(student, college);
        mockMvc.perform(get("/api/v1/routes/" + route + "/stops")
                        .param("trip", "MORNING")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].stopId").value(stop))
                .andExpect(jsonPath("$[0].typicalArrival").value("07:23:00"))
                .andExpect(jsonPath("$[0].sampleCount").value(6))
                .andExpect(jsonPath("$[0].typicalDelayMinutes").value(3))
                .andExpect(jsonPath("$[1].stopId").value(stopFew))
                .andExpect(jsonPath("$[1].typicalArrival").doesNotExist())
                .andExpect(jsonPath("$[1].sampleCount").doesNotExist());

        // Cached in Redis
        String cacheVal = redisTemplate.opsForValue()
                .get(StopArrivalPredictionService.cacheKey(route, Trip.TripType.MORNING));
        assertThat(cacheVal).isNotBlank().contains(stop + "|07:23|6|3");

        // Retention: 121-day old row deleted, recent rows kept
        OffsetDateTime oldStart = OffsetDateTime.now(testClock).minusDays(121);
        Long oldTrip = insertTrip(route, driver, Trip.TripType.MORNING, "ENDED", "DRIVER", oldStart);
        insertArrival(oldTrip, stop, oldStart.plusMinutes(20), scheduled);
        long deleted = retentionJob.deleteOldStopArrivals();
        assertThat(deleted).isEqualTo(1L);
    }

    private Long insertTrip(Long routeId, Long driverId, Trip.TripType tripType,
                            String status, String endedBy, OffsetDateTime startedAt) {
        return jdbcTemplate.queryForObject(
                "INSERT INTO trip (route_id, driver_id, trip_type, status, ended_by, started_at, ended_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
                Long.class,
                routeId, driverId, tripType.name(), status, endedBy, startedAt, startedAt.plusHours(1)
        );
    }

    private void insertArrival(Long tripId, Long stopId, OffsetDateTime arrivedAt, LocalTime scheduled) {
        jdbcTemplate.update(
                "INSERT INTO stop_arrival (trip_id, stop_id, arrived_at, scheduled_time) VALUES (?, ?, ?, ?)",
                tripId, stopId, arrivedAt, scheduled
        );
    }
}
