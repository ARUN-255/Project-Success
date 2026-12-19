package com.bronzera.mybus.push;

import com.bronzera.mybus.location.LocationService;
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
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(PushNotificationIntegrationTest.FakePushConfig.class)
class PushNotificationIntegrationTest extends IntegrationTestBase {

    @TestConfiguration
    static class FakePushConfig {
        @Bean
        @Primary
        RecordingPushSender recordingPushSender() {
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
            int sent = snapshot.size() - invalid.size();
            return new SendResult(sent, invalid.size(), invalid);
        }
    }

    @Autowired
    private RecordingPushSender fakeSender;

    @Autowired
    private DeviceTokenRepository deviceTokenRepository;

    @Autowired
    private TripService tripService;

    @Autowired
    private LocationService locationService;

    private Long collegeId;
    private Long student1Id;
    private Long student2Id;
    private String student1Jwt;
    private String student2Jwt;
    private Long driverId;
    private Long routeId;
    private Long stop1Id;
    private Long stop2Id;

    @BeforeEach
    void setUp() {
        fakeSender.reset();
        collegeId = testData.createCollege("Push College", "push.ac.in");
        student1Id = testData.createStudent(collegeId, "P001", true);
        student2Id = testData.createStudent(collegeId, "P002", true);
        student1Jwt = testData.studentToken(student1Id, collegeId);
        student2Jwt = testData.studentToken(student2Id, collegeId);
        driverId = testData.createDriver(collegeId, "DRV-P1", "drv-p1@push.ac.in", "dev-1");
        Long busId = testData.createBus(collegeId, "B1");
        routeId = testData.createRoute(busId, "North Express");
        stop1Id = testData.createStop(collegeId, "Stop One", 13.0827, 80.2707);
        stop2Id = testData.createStop(collegeId, "Stop Two", 13.0927, 80.2807);
        testData.addRouteStop(routeId, stop1Id, Trip.TripType.MORNING, 1, LocalTime.of(7, 0), LocalTime.of(16, 0));
        testData.addRouteStop(routeId, stop2Id, Trip.TripType.MORNING, 2, LocalTime.of(7, 15), LocalTime.of(16, 15));
        testData.addStudentRoutePref(student1Id, routeId, stop1Id, Trip.TripType.MORNING);
        testData.addStudentRoutePref(student2Id, routeId, stop1Id, Trip.TripType.MORNING);
    }

    @Test
    void registerMoveAndDeleteDeviceToken() throws Exception {
        mockMvc.perform(put("/api/v1/me/device-token")
                .header("Authorization", "Bearer " + student1Jwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"tok-shared\",\"platform\":\"ANDROID\",\"appVersion\":\"1.0.0\"}"))
            .andExpect(status().isNoContent());

        assertThat(deviceTokenRepository.findByToken("tok-shared"))
            .isPresent()
            .get()
            .extracting(dt -> dt.getStudent().getId())
            .isEqualTo(student1Id);

        // Move token to student2 when device changes hands
        mockMvc.perform(put("/api/v1/me/device-token")
                .header("Authorization", "Bearer " + student2Jwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"tok-shared\",\"platform\":\"ANDROID\",\"appVersion\":\"1.0.1\"}"))
            .andExpect(status().isNoContent());

        assertThat(deviceTokenRepository.findByToken("tok-shared"))
            .isPresent()
            .get()
            .extracting(dt -> dt.getStudent().getId())
            .isEqualTo(student2Id);

        // Delete on logout
        mockMvc.perform(delete("/api/v1/me/device-token")
                .header("Authorization", "Bearer " + student2Jwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"tok-shared\"}"))
            .andExpect(status().isNoContent());

        assertThat(deviceTokenRepository.findByToken("tok-shared")).isEmpty();
    }

    @Test
    void notificationPrefsGetPatchAndRespectedByTriggers() throws Exception {
        mockMvc.perform(get("/api/v1/me/notification-prefs")
                .header("Authorization", "Bearer " + student1Jwt))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.notifyStarted").value(true))
            .andExpect(jsonPath("$.notifyNear").value(true))
            .andExpect(jsonPath("$.notifyNotRunning").value(true));

        // Disable started alerts for student1
        mockMvc.perform(patch("/api/v1/me/notification-prefs")
                .header("Authorization", "Bearer " + student1Jwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"notifyStarted\":false}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.notifyStarted").value(false))
            .andExpect(jsonPath("$.notifyNear").value(true));

        registerToken(student1Jwt, "tok-s1");
        registerToken(student2Jwt, "tok-s2");

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(0, 0), LocalTime.of(23, 59), null, null, true);

        TripService.TripResponse started = tripService.startTrip(routeId, driverId, "dev-1");
        assertThat(started.id()).isNotNull();

        assertThat(fakeSender.calls).hasSize(1);
        assertThat(fakeSender.calls.get(0).tokens()).containsExactly("tok-s2");
        assertThat(fakeSender.calls.get(0).message().type()).isEqualTo(PushNotificationService.TYPE_STARTED);
        assertThat(fakeSender.calls.get(0).message().androidChannelId()).isEqualTo(PushMessage.CHANNEL_BUS_UPDATES);
    }

    @Test
    void allThreeTriggersFireOncePerTripAndDeleteInvalidTokens() throws Exception {
        registerToken(student1Jwt, "tok-good");
        registerToken(student2Jwt, "tok-bad");
        fakeSender.invalidTokensToReturn = Collections.singleton("tok-bad");

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(0, 0), LocalTime.of(23, 59), null, null, true);

        // 1) Trip started
        TripService.TripResponse trip = tripService.startTrip(routeId, driverId, "dev-1");
        assertThat(fakeSender.calls).hasSize(1);
        assertThat(fakeSender.calls.get(0).tokens()).containsExactlyInAnyOrder("tok-good", "tok-bad");
        // Invalid token must have been deleted
        assertThat(deviceTokenRepository.findByToken("tok-bad")).isEmpty();

        // Calling startTrip again is idempotent and does not send again
        tripService.startTrip(routeId, driverId, "dev-1");
        assertThat(fakeSender.calls).hasSize(1);

        // 2) Bus near your stop (two pings near stop1 should only trigger once)
        locationService.recordDriverPing(trip.id(), driverId, 13.0828, 80.2708, 8.0, 10.0, Instant.now(testClock).toEpochMilli());
        locationService.recordDriverPing(trip.id(), driverId, 13.0827, 80.2707, 8.0, 10.0, Instant.now(testClock).toEpochMilli());

        assertThat(fakeSender.calls).hasSize(2);
        assertThat(fakeSender.calls.get(1).message().type()).isEqualTo(PushNotificationService.TYPE_NEAR);
        assertThat(fakeSender.calls.get(1).tokens()).containsExactly("tok-good");

        // 3) Bus not running (missed-start alert)
        tripService.recordMissedStart(routeId, today, Trip.TripType.MORNING);
        tripService.recordMissedStart(routeId, today, Trip.TripType.MORNING);

        assertThat(fakeSender.calls).hasSize(3);
        assertThat(fakeSender.calls.get(2).message().type()).isEqualTo(PushNotificationService.TYPE_NOT_RUNNING);
        assertThat(fakeSender.calls.get(2).tokens()).containsExactly("tok-good");
    }

    private void registerToken(String jwt, String token) throws Exception {
        mockMvc.perform(put("/api/v1/me/device-token")
                .header("Authorization", "Bearer " + jwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + token + "\",\"platform\":\"ANDROID\",\"appVersion\":\"1.0.0\"}"))
            .andExpect(status().isNoContent());
    }
}
