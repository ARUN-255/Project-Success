package com.bronzera.mybus.trip;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import java.time.LocalDate;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TripIntegrationTest extends IntegrationTestBase {

    @Autowired
    private TripRepository tripRepository;

    @Test
    void startTrip_succeedsInsideScheduledWindow() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(7, 30), LocalTime.of(9, 0), null, null, true);

        mockMvc.perform(post("/api/v1/trips/start")
                        .header("Authorization", "Bearer " + testData.driverToken(driverId, collegeId, "dev-1"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":" + routeId + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.routeId").value(routeId))
                .andExpect(jsonPath("$.driverId").value(driverId))
                .andExpect(jsonPath("$.tripType").value("MORNING"))
                .andExpect(jsonPath("$.status").value("RUNNING"));
    }

    @Test
    void startTrip_resumesSameDriverRunningTrip() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(7, 30), LocalTime.of(9, 0), null, null, true);

        String token = testData.driverToken(driverId, collegeId, "dev-1");
        mockMvc.perform(post("/api/v1/trips/start")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":" + routeId + "}"))
                .andExpect(status().isCreated());

        Long runningTripId = tripRepository.findByRouteIdAndStatus(routeId, Trip.TripStatus.RUNNING)
                .orElseThrow().getId();

        mockMvc.perform(post("/api/v1/trips/start")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":" + routeId + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(runningTripId))
                .andExpect(jsonPath("$.status").value("RUNNING"));
    }

    @Test
    void startTrip_rejectsSecondTripWhenRouteAlreadyRunning() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driver1 = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long driver2 = testData.createDriver(collegeId, "drv2", "drv2@test.edu", "dev-2");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(7, 30), LocalTime.of(9, 0), null, null, true);

        mockMvc.perform(post("/api/v1/trips/start")
                        .header("Authorization", "Bearer " + testData.driverToken(driver1, collegeId, "dev-1"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":" + routeId + "}"))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/trips/start")
                        .header("Authorization", "Bearer " + testData.driverToken(driver2, collegeId, "dev-2"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":" + routeId + "}"))
                .andExpect(status().isConflict());
    }

    @Test
    void endTrip_driverEndsOwnTrip() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long tripId = testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        mockMvc.perform(post("/api/v1/trips/{tripId}/end", tripId)
                        .header("Authorization", "Bearer " + testData.driverToken(driverId, collegeId, "dev-1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENDED"))
                .andExpect(jsonPath("$.endedBy").value("DRIVER"));
    }

    @Test
    void endTrip_driverCannotEndSomeoneElsesTrip() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driver1 = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long driver2 = testData.createDriver(collegeId, "drv2", "drv2@test.edu", "dev-2");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long tripId = testData.createRunningTrip(routeId, driver1, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        mockMvc.perform(post("/api/v1/trips/{tripId}/end", tripId)
                        .header("Authorization", "Bearer " + testData.driverToken(driver2, collegeId, "dev-2")))
                .andExpect(status().isForbidden());

        Trip trip = tripRepository.findById(tripId).orElseThrow();
        assertEquals(Trip.TripStatus.RUNNING, trip.getStatus());
    }
}
