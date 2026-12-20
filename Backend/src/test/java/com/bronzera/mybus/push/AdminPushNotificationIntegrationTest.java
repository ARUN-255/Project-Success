package com.bronzera.mybus.push;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import com.bronzera.mybus.trip.TripService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(AdminPushNotificationIntegrationTest.FakeAdminPushConfig.class)
class AdminPushNotificationIntegrationTest extends IntegrationTestBase {

    @TestConfiguration
    static class FakeAdminPushConfig {
        @Bean
        @Primary
        RecordingPushSender recordingAdminPushSender() {
            return new RecordingPushSender();
        }
    }

    static class RecordingPushSender implements PushSender {
        record Call(List<String> tokens, PushMessage message) {}

        final List<Call> calls = new CopyOnWriteArrayList<>();
        volatile Set<String> invalidTokensToReturn = Set.of();

        void reset() {
            calls.clear();
            invalidTokensToReturn = Set.of();
        }

        @Override
        public SendResult send(List<String> tokens, PushMessage message) {
            List<String> snapshot = new ArrayList<>(tokens);
            calls.add(new Call(snapshot, message));
            List<String> invalid = snapshot.stream()
                .filter(t -> invalidTokensToReturn.contains(t))
                .toList();
            return new SendResult(snapshot.size() - invalid.size(), invalid.size(), invalid);
        }
    }

    @Autowired
    private RecordingPushSender fakeSender;

    @Autowired
    private AdminDeviceTokenRepository adminDeviceTokenRepository;

    @Autowired
    private TripService tripService;

    private Long collegeAId;
    private Long collegeBId;
    private Long adminAId;
    private Long adminBId;
    private String adminAJwt;
    private String adminBJwt;
    private Long studentAId;
    private String studentAJwt;
    private Long routeAId;
    private Long stopAId;

    @BeforeEach
    void setUp() {
        fakeSender.reset();
        testClock.setInstant(Instant.parse("2026-12-20T02:30:00Z")); // 08:00 IST

        collegeAId = testData.createCollege("College A", "collega.edu");
        collegeBId = testData.createCollege("College B", "collegb.edu");

        adminAId = testData.createAdmin(collegeAId, "admina@collega.edu", false);
        adminBId = testData.createAdmin(collegeBId, "adminb@collegb.edu", false);
        adminAJwt = testData.adminToken(adminAId, collegeAId);
        adminBJwt = testData.adminToken(adminBId, collegeBId);

        studentAId = testData.createStudent(collegeAId, "REG-A1", true);
        studentAJwt = testData.studentToken(studentAId, collegeAId);

        Long busAId = testData.createBus(collegeAId, "TN-01-AA-1001");
        routeAId = testData.createRoute(busAId, "Route Alpha");
        stopAId = testData.createStop(collegeAId, "Main Gate", 13.0827, 80.2707);
        testData.addRouteStop(routeAId, stopAId, Trip.TripType.MORNING, 1, LocalTime.of(7, 45), LocalTime.of(16, 30));
        testData.createSchedule(routeAId, LocalDate.of(2026, 12, 20),
            LocalTime.of(7, 30), LocalTime.of(9, 0),
            LocalTime.of(16, 0), LocalTime.of(18, 0), true);
        testData.addStudentRoutePref(studentAId, routeAId, stopAId, Trip.TripType.MORNING);
    }

    private void awaitCalls(String type) throws InterruptedException {
        long deadline = System.currentTimeMillis() + 3000;
        while (System.currentTimeMillis() < deadline) {
            if (fakeSender.calls.stream().anyMatch(c -> type.equals(c.message().type()))) {
                return;
            }
            Thread.sleep(30);
        }
    }

    @Test
    void registerAndDeleteAdminDeviceToken_enforcesRole() throws Exception {
        String body = """
            {"token":"adm-tok-1","platform":"ANDROID","appVersion":"1.0.0","language":"en"}
            """;

        // Student cannot register admin device token
        mockMvc.perform(put("/api/v1/admin/me/device-token")
                .header("Authorization", "Bearer " + studentAJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isForbidden());

        // Admin registers successfully
        mockMvc.perform(put("/api/v1/admin/me/device-token")
                .header("Authorization", "Bearer " + adminAJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isNoContent());

        assertThat(adminDeviceTokenRepository.findByToken("adm-tok-1")).isPresent();

        // Admin deletes token on logout
        mockMvc.perform(delete("/api/v1/admin/me/device-token")
                .header("Authorization", "Bearer " + adminAJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"adm-tok-1\"}"))
            .andExpect(status().isNoContent());

        assertThat(adminDeviceTokenRepository.findByToken("adm-tok-1")).isEmpty();
    }

    @Test
    void missedStart_notifiesOnlyMatchingCollegeAdmins() throws Exception {
        mockMvc.perform(put("/api/v1/admin/me/device-token")
                .header("Authorization", "Bearer " + adminAJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"adm-a-missed\",\"platform\":\"ANDROID\",\"language\":\"en\"}"))
            .andExpect(status().isNoContent());

        mockMvc.perform(put("/api/v1/admin/me/device-token")
                .header("Authorization", "Bearer " + adminBJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"adm-b-missed\",\"platform\":\"ANDROID\",\"language\":\"en\"}"))
            .andExpect(status().isNoContent());

        tripService.recordMissedStart(routeAId, LocalDate.of(2026, 12, 20), Trip.TripType.MORNING);

        awaitCalls(PushNotificationService.TYPE_ADMIN_NOT_RUNNING);

        List<RecordingPushSender.Call> adminCalls = fakeSender.calls.stream()
            .filter(c -> PushNotificationService.TYPE_ADMIN_NOT_RUNNING.equals(c.message().type()))
            .toList();
        assertThat(adminCalls).hasSize(1);
        assertThat(adminCalls.get(0).tokens()).containsExactly("adm-a-missed");
    }

    @Test
    void studentRequest_notifiesCollegeAdminsAndCleansUpInvalidToken() throws Exception {
        mockMvc.perform(put("/api/v1/admin/me/device-token")
                .header("Authorization", "Bearer " + adminAJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"adm-a-stale\",\"platform\":\"ANDROID\",\"language\":\"en\"}"))
            .andExpect(status().isNoContent());

        fakeSender.invalidTokensToReturn = Set.of("adm-a-stale");

        mockMvc.perform(post("/api/v1/requests")
                .header("Authorization", "Bearer " + studentAJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"routeId\":" + routeAId + ",\"tripType\":\"MORNING\"}"))
            .andExpect(status().isCreated());

        awaitCalls(PushNotificationService.TYPE_ADMIN_REQUEST);

        List<RecordingPushSender.Call> reqCalls = fakeSender.calls.stream()
            .filter(c -> PushNotificationService.TYPE_ADMIN_REQUEST.equals(c.message().type()))
            .toList();
        assertThat(reqCalls).hasSize(1);
        assertThat(reqCalls.get(0).tokens()).containsExactly("adm-a-stale");

        // Invalid token cleanup runs inside requiresNewTx right after send
        long deadline = System.currentTimeMillis() + 2000;
        while (System.currentTimeMillis() < deadline && adminDeviceTokenRepository.findByToken("adm-a-stale").isPresent()) {
            Thread.sleep(30);
        }
        assertThat(adminDeviceTokenRepository.findByToken("adm-a-stale")).isEmpty();
    }
}
