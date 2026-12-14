package com.bronzera.mybus.request;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.time.LocalDate;
import java.time.LocalTime;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RequestIntegrationTest extends IntegrationTestBase {

    @Test
    void createRequest_succeedsAndAllowsOnlyOnePerStudentPerTrip() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long studentId = testData.createStudent(collegeId, "REG1", true);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.08, 80.27);
        testData.addStudentRoutePref(studentId, routeId, stopId, Trip.TripType.MORNING);

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(7, 30), LocalTime.of(9, 0), null, null, true);

        String studentJwt = testData.studentToken(studentId, collegeId);
        mockMvc.perform(post("/api/v1/requests")
                        .header("Authorization", "Bearer " + studentJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"tripType":"MORNING"}
                                """.formatted(routeId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.routeRequestCount").value(1));

        mockMvc.perform(post("/api/v1/requests")
                        .header("Authorization", "Bearer " + studentJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"tripType":"MORNING"}
                                """.formatted(routeId)))
                .andExpect(status().isConflict());
    }

    @Test
    void createRequest_rejectedOutsideScheduledWindow() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long studentId = testData.createStudent(collegeId, "REG1", true);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.08, 80.27);
        testData.addStudentRoutePref(studentId, routeId, stopId, Trip.TripType.MORNING);

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(7, 30), LocalTime.of(9, 0), null, null, true);
        testClock.setDateTime(today, LocalTime.of(6, 0));

        mockMvc.perform(post("/api/v1/requests")
                        .header("Authorization", "Bearer " + testData.studentToken(studentId, collegeId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"tripType":"MORNING"}
                                """.formatted(routeId)))
                .andExpect(status().isConflict());
    }

    @Test
    void createRequest_rejectedWhenBusAlreadyRunning() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long studentId = testData.createStudent(collegeId, "REG1", true);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.08, 80.27);
        testData.addStudentRoutePref(studentId, routeId, stopId, Trip.TripType.MORNING);

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(7, 30), LocalTime.of(9, 0), null, null, true);
        testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        mockMvc.perform(post("/api/v1/requests")
                        .header("Authorization", "Bearer " + testData.studentToken(studentId, collegeId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"tripType":"MORNING"}
                                """.formatted(routeId)))
                .andExpect(status().isConflict());
    }
}
