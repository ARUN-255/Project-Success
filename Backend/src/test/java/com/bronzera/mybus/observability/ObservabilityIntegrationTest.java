package com.bronzera.mybus.observability;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.support.TestDataHelper;
import com.bronzera.mybus.trip.Trip;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ObservabilityIntegrationTest extends IntegrationTestBase {

    @Autowired private TestDataHelper data;
    @Autowired private MeterRegistry meterRegistry;

    @Test
    void requestId_generatedAndEchoedEvenOnFailedAuth() throws Exception {
        MvcResult generated = mockMvc.perform(get("/api/v1/colleges"))
                .andExpect(status().isOk())
                .andExpect(header().exists("X-Request-Id"))
                .andReturn();
        assertThat(generated.getResponse().getHeader("X-Request-Id")).isNotBlank();

        mockMvc.perform(post("/api/v1/auth/admin/login")
                        .header("X-Request-Id", "trace-obs-401")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"missing@college.edu\",\"password\":\"wrongpass\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Request-Id", "trace-obs-401"));
    }

    @Test
    void pingCounter_incrementsWithTagsOnAcceptedAndRejectedStudentPings() throws Exception {
        Long collegeId = data.createCollege("Obs College", "obscollege.edu");
        Long busId = data.createBus(collegeId, "BOBS");
        Long driverId = data.createDriver(collegeId, "OBS-DRV", "obsdrv@obscollege.edu", "dev-obs");
        Long routeId = data.createRoute(busId, "Obs Route");
        Long stopId = data.createStop(collegeId, "Obs Stop", 13.0827, 80.2707);
        data.addRouteStop(routeId, stopId, Trip.TripType.MORNING, 1, LocalTime.of(8, 0), LocalTime.of(17, 0));
        data.createSchedule(routeId, LocalDate.now(testClock),
                LocalTime.of(7, 30), LocalTime.of(9, 30),
                LocalTime.of(16, 30), LocalTime.of(18, 30), true);
        data.createRunningTrip(routeId, driverId, Trip.TripType.MORNING, OffsetDateTime.now(testClock));

        Long studentId = data.createStudent(collegeId, "OBS100", true);
        data.addStudentRoutePref(studentId, routeId, stopId, Trip.TripType.MORNING);
        String token = data.studentToken(studentId, collegeId);

        double beforeRejected = meterRegistry.counter("mybus.location.pings", "source", "student", "result", "speed_too_low").count();
        double beforeAccepted = meterRegistry.counter("mybus.location.pings", "source", "student", "result", "accepted").count();

        mockMvc.perform(post("/api/v1/locations/student-ping")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":%d,\"latitude\":13.0827,\"longitude\":80.2707,\"speedMps\":1.0,\"accuracy\":10.0}".formatted(routeId)))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/locations/student-ping")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":%d,\"latitude\":13.0827,\"longitude\":80.2707,\"speedMps\":10.0,\"accuracy\":10.0}".formatted(routeId)))
                .andExpect(status().isNoContent());

        assertThat(meterRegistry.counter("mybus.location.pings", "source", "student", "result", "speed_too_low").count())
                .isEqualTo(beforeRejected + 1.0);
        assertThat(meterRegistry.counter("mybus.location.pings", "source", "student", "result", "accepted").count())
                .isEqualTo(beforeAccepted + 1.0);
    }

    @Test
    void rateLimiter_returns429AfterLimitResetsAfterWindowAndNeverPenalisesSuccess() throws Exception {
        Long collegeId = data.createCollege("RL College", "rlcollege.edu");
        data.createAdmin(collegeId, "admin@rlcollege.edu", false);

        for (int i = 0; i < 12; i++) {
            mockMvc.perform(post("/api/v1/auth/admin/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"email\":\"admin@rlcollege.edu\",\"password\":\"AdminPass123!\"}"))
                    .andExpect(status().isOk());
        }

        for (int i = 0; i < 10; i++) {
            mockMvc.perform(post("/api/v1/auth/admin/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"email\":\"missing@rlcollege.edu\",\"password\":\"wrong-pass\"}"))
                    .andExpect(status().isUnauthorized());
        }

        MvcResult limited = mockMvc.perform(post("/api/v1/auth/admin/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"missing@rlcollege.edu\",\"password\":\"wrong-pass\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andReturn();
        assertThat(Long.parseLong(limited.getResponse().getHeader("Retry-After"))).isGreaterThan(0);

        testClock.advance(Duration.ofSeconds(901));
        mockMvc.perform(post("/api/v1/auth/admin/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"admin@rlcollege.edu\",\"password\":\"AdminPass123!\"}"))
                .andExpect(status().isOk());
    }
}
