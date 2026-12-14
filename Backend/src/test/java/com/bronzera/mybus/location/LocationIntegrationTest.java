package com.bronzera.mybus.location;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import java.time.Duration;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class LocationIntegrationTest extends IntegrationTestBase {

    @Autowired
    private LocationRepository locationRepository;

    @Test
    void driverPing_savedAndReturnedInLiveEndpoint() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.0827, 80.2707);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 0), LocalTime.of(17, 0));
        Long tripId = testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        mockMvc.perform(post("/api/v1/locations/driver-ping")
                        .header("Authorization", "Bearer " + testData.driverToken(driverId, collegeId, "dev-1"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"tripId":%d,"latitude":13.0827,"longitude":80.2707,"speedMps":8.5,"accuracy":10.0}
                                """.formatted(tripId)))
                .andExpect(status().isNoContent());

        assertEquals(1L, locationRepository.count());

        mockMvc.perform(get("/api/v1/locations/live")
                        .param("routeId", String.valueOf(routeId))
                        .header("Authorization", "Bearer " + testData.driverToken(driverId, collegeId, "dev-1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("DRIVER"))
                .andExpect(jsonPath("$.stale").value(false))
                .andExpect(jsonPath("$.lat").value(13.0827));
    }

    @Test
    void liveLocation_reportedAsStaleAfterTwentySeconds() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.0827, 80.2707);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 0), LocalTime.of(17, 0));
        Long tripId = testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        String token = testData.driverToken(driverId, collegeId, "dev-1");
        mockMvc.perform(post("/api/v1/locations/driver-ping")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"tripId":%d,"latitude":13.0827,"longitude":80.2707,"speedMps":8.5,"accuracy":10.0}
                                """.formatted(tripId)))
                .andExpect(status().isNoContent());

        testClock.advance(Duration.ofSeconds(25));

        mockMvc.perform(get("/api/v1/locations/live")
                        .param("tripId", String.valueOf(tripId))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stale").value(true))
                .andExpect(jsonPath("$.ageSeconds").value(25));
    }

    @Test
    void studentPing_rejectedWhenTripNotRunning() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long studentId = testData.createStudent(collegeId, "REG1", true);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.0827, 80.2707);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 0), LocalTime.of(17, 0));
        testData.addStudentRoutePref(studentId, routeId, stopId, Trip.TripType.MORNING);

        mockMvc.perform(post("/api/v1/locations/student-ping")
                        .header("Authorization", "Bearer " + testData.studentToken(studentId, collegeId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"latitude":13.0827,"longitude":80.2707,"speedMps":5.0,"accuracy":10.0}
                                """.formatted(routeId)))
                .andExpect(status().isNoContent());

        assertEquals(0L, locationRepository.count());
    }

    @Test
    void studentPing_rejectedWhenShareLocationOff() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long studentId = testData.createStudent(collegeId, "REG1", false);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.0827, 80.2707);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 0), LocalTime.of(17, 0));
        testData.addStudentRoutePref(studentId, routeId, stopId, Trip.TripType.MORNING);
        testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        mockMvc.perform(post("/api/v1/locations/student-ping")
                        .header("Authorization", "Bearer " + testData.studentToken(studentId, collegeId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"latitude":13.0827,"longitude":80.2707,"speedMps":5.0,"accuracy":10.0}
                                """.formatted(routeId)))
                .andExpect(status().isNoContent());

        assertEquals(0L, locationRepository.count());
    }

    @Test
    void studentPing_rejectedWhenNoRoutePreference() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long studentId = testData.createStudent(collegeId, "REG1", true);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.0827, 80.2707);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 0), LocalTime.of(17, 0));
        testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        mockMvc.perform(post("/api/v1/locations/student-ping")
                        .header("Authorization", "Bearer " + testData.studentToken(studentId, collegeId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"latitude":13.0827,"longitude":80.2707,"speedMps":5.0,"accuracy":10.0}
                                """.formatted(routeId)))
                .andExpect(status().isNoContent());

        assertEquals(0L, locationRepository.count());
    }

    @Test
    void studentPing_rejectedWhenSpeedBelowEightKmh() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long studentId = testData.createStudent(collegeId, "REG1", true);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.0827, 80.2707);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 0), LocalTime.of(17, 0));
        testData.addStudentRoutePref(studentId, routeId, stopId, Trip.TripType.MORNING);
        testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        // 1.5 m/s = 5.4 km/h (< 8.0 km/h)
        mockMvc.perform(post("/api/v1/locations/student-ping")
                        .header("Authorization", "Bearer " + testData.studentToken(studentId, collegeId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"latitude":13.0827,"longitude":80.2707,"speedMps":1.5,"accuracy":10.0}
                                """.formatted(routeId)))
                .andExpect(status().isNoContent());

        assertEquals(0L, locationRepository.count());
    }

    @Test
    void studentPing_rejectedWhenMoreThanTwoKmFromAnyStop() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long studentId = testData.createStudent(collegeId, "REG1", true);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.0827, 80.2707);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 0), LocalTime.of(17, 0));
        testData.addStudentRoutePref(studentId, routeId, stopId, Trip.TripType.MORNING);
        testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        // ~5.5 km north of stop
        mockMvc.perform(post("/api/v1/locations/student-ping")
                        .header("Authorization", "Bearer " + testData.studentToken(studentId, collegeId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"latitude":13.1327,"longitude":80.2707,"speedMps":5.0,"accuracy":10.0}
                                """.formatted(routeId)))
                .andExpect(status().isNoContent());

        assertEquals(0L, locationRepository.count());
    }

    @Test
    void studentPing_acceptedWhenValid() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long studentId = testData.createStudent(collegeId, "REG1", true);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stopId = testData.createStop(collegeId, "Main Gate", 13.0827, 80.2707);
        testData.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 0), LocalTime.of(17, 0));
        testData.addStudentRoutePref(studentId, routeId, stopId, Trip.TripType.MORNING);
        testData.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, testClock.instant().atZone(testClock.getZone()).toOffsetDateTime());

        String studentJwt = testData.studentToken(studentId, collegeId);
        // 4.0 m/s = 14.4 km/h (>= 8.0 km/h), ~110 m from stop (<= 2 km)
        mockMvc.perform(post("/api/v1/locations/student-ping")
                        .header("Authorization", "Bearer " + studentJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"latitude":13.0837,"longitude":80.2707,"speedMps":4.0,"accuracy":12.0}
                                """.formatted(routeId)))
                .andExpect(status().isNoContent());

        assertEquals(1L, locationRepository.count());

        mockMvc.perform(get("/api/v1/locations/live")
                        .param("routeId", String.valueOf(routeId))
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("STUDENT"));
    }
}
