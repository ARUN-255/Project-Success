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
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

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
        final AtomicInteger attempts = new AtomicInteger(0);
        volatile Set<String> invalidTokensToReturn = Set.of();
        volatile boolean throwOnSend = false;

        void reset() {
            calls.clear();
            attempts.set(0);
            invalidTokensToReturn = Set.of();
            throwOnSend = false;
        }

        @Override
        public SendResult send(List<String> tokens, PushMessage message) {
            attempts.incrementAndGet();
            if (throwOnSend) {
                throw new RuntimeException("Simulated FCM outage");
            }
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
            .satisfies(dt -> {
                assertThat(dt.getStudent().getId()).isEqualTo(student1Id);
                assertThat(dt.getLanguage()).isEqualTo("en");
            });

        // Student2 cannot silently hijack student1's registered token (409)
        mockMvc.perform(put("/api/v1/me/device-token")
                .header("Authorization", "Bearer " + student2Jwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"tok-shared\",\"platform\":\"ANDROID\",\"appVersion\":\"1.0.1\",\"language\":\"ta\"}"))
            .andExpect(status().isConflict());

        assertThat(deviceTokenRepository.findByToken("tok-shared"))
            .isPresent()
            .get()
            .satisfies(dt -> {
                assertThat(dt.getStudent().getId()).isEqualTo(student1Id);
                assertThat(dt.getLanguage()).isEqualTo("en");
            });

        // Student1 logs out and deletes the token, then student2 can register it
        mockMvc.perform(delete("/api/v1/me/device-token")
                .header("Authorization", "Bearer " + student1Jwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"tok-shared\"}"))
            .andExpect(status().isNoContent());

        mockMvc.perform(put("/api/v1/me/device-token")
                .header("Authorization", "Bearer " + student2Jwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"tok-shared\",\"platform\":\"ANDROID\",\"appVersion\":\"1.0.1\",\"language\":\"ta\"}"))
            .andExpect(status().isNoContent());

        assertThat(deviceTokenRepository.findByToken("tok-shared"))
            .isPresent()
            .get()
            .satisfies(dt -> {
                assertThat(dt.getStudent().getId()).isEqualTo(student2Id);
                assertThat(dt.getLanguage()).isEqualTo("ta");
            });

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

        registerToken(student1Jwt, "tok-s1", "en");
        registerToken(student2Jwt, "tok-s2", "en");

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(0, 0), LocalTime.of(23, 59), null, null, true);

        TripService.TripResponse started = tripService.startTrip(routeId, driverId, "dev-1");
        assertThat(started.id()).isNotNull();

        awaitCalls(1);
        assertThat(fakeSender.calls).hasSize(1);
        assertThat(fakeSender.calls.get(0).tokens()).containsExactly("tok-s2");
        assertThat(fakeSender.calls.get(0).message().type()).isEqualTo(PushNotificationService.TYPE_STARTED);
        assertThat(fakeSender.calls.get(0).message().androidChannelId()).isEqualTo(PushMessage.CHANNEL_BUS_UPDATES);
    }

    @Test
    void allThreeTriggersFireOncePerTripAndDeleteInvalidTokens() throws Exception {
        registerToken(student1Jwt, "tok-good", "en");
        registerToken(student2Jwt, "tok-bad", "en");
        fakeSender.invalidTokensToReturn = Collections.singleton("tok-bad");

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(0, 0), LocalTime.of(23, 59), null, null, true);

        // 1) Trip started
        TripService.TripResponse trip = tripService.startTrip(routeId, driverId, "dev-1");
        awaitCalls(1);
        assertThat(fakeSender.calls).hasSize(1);
        assertThat(fakeSender.calls.get(0).tokens()).containsExactlyInAnyOrder("tok-good", "tok-bad");
        awaitCondition(() -> deviceTokenRepository.findByToken("tok-bad").isEmpty());

        // Calling startTrip again is idempotent and does not send again
        tripService.startTrip(routeId, driverId, "dev-1");
        Thread.sleep(150);
        assertThat(fakeSender.calls).hasSize(1);

        // 2) Bus near your stop (two pings near stop1 should only trigger once)
        locationService.recordDriverPing(trip.id(), driverId, 13.0828, 80.2708, 8.0, 10.0, Instant.now(testClock).toEpochMilli());
        locationService.recordDriverPing(trip.id(), driverId, 13.0827, 80.2707, 8.0, 10.0, Instant.now(testClock).toEpochMilli());

        awaitCalls(2);
        assertThat(fakeSender.calls).hasSize(2);
        assertThat(fakeSender.calls.get(1).message().type()).isEqualTo(PushNotificationService.TYPE_NEAR);
        assertThat(fakeSender.calls.get(1).message().data().get("tripType")).isEqualTo("MORNING");
        assertThat(fakeSender.calls.get(1).tokens()).containsExactly("tok-good");

        // 3) Bus not running (missed-start alert)
        tripService.recordMissedStart(routeId, today, Trip.TripType.MORNING);
        tripService.recordMissedStart(routeId, today, Trip.TripType.MORNING);

        awaitCalls(3);
        assertThat(fakeSender.calls).hasSize(3);
        assertThat(fakeSender.calls.get(2).message().type()).isEqualTo(PushNotificationService.TYPE_NOT_RUNNING);
        assertThat(fakeSender.calls.get(2).tokens()).containsExactly("tok-good");
    }

    @Test
    void senderThrowingDoesNotFailOrRollbackTripStart() throws Exception {
        registerToken(student1Jwt, "tok-boom", "en");
        fakeSender.throwOnSend = true;

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(0, 0), LocalTime.of(23, 59), null, null, true);

        TripService.TripResponse started = tripService.startTrip(routeId, driverId, "dev-1");
        assertThat(started.id()).isNotNull();

        awaitCondition(() -> fakeSender.attempts.get() >= 1);

        String statusInDb = jdbcTemplate.queryForObject(
            "SELECT status FROM trip WHERE id = ?", String.class, started.id()
        );
        assertThat(statusInDb).isEqualTo("RUNNING");
    }

    @Test
    void loopingRouteSkipsAlreadyArrivedAndBeyondNextThreeStops() throws Exception {
        Long busId = testData.createBus(collegeId, "B-LOOP");
        Long loopRouteId = testData.createRoute(busId, "Loop Route");
        Long s1 = testData.createStop(collegeId, "Loop Start", 13.0800, 80.2700);
        Long s2 = testData.createStop(collegeId, "Loop Far 2", 13.2000, 80.2700);
        Long s3 = testData.createStop(collegeId, "Loop Far 3", 13.2500, 80.2700);
        Long s4 = testData.createStop(collegeId, "Loop Far 4", 13.3000, 80.2700);
        Long s5 = testData.createStop(collegeId, "Loop Return", 13.0801, 80.2701); // same area as s1, index 4 (beyond next 3)

        testData.addRouteStop(loopRouteId, s1, Trip.TripType.MORNING, 1, LocalTime.of(7, 0), LocalTime.of(16, 0));
        testData.addRouteStop(loopRouteId, s2, Trip.TripType.MORNING, 2, LocalTime.of(7, 10), LocalTime.of(16, 10));
        testData.addRouteStop(loopRouteId, s3, Trip.TripType.MORNING, 3, LocalTime.of(7, 20), LocalTime.of(16, 20));
        testData.addRouteStop(loopRouteId, s4, Trip.TripType.MORNING, 4, LocalTime.of(7, 30), LocalTime.of(16, 30));
        testData.addRouteStop(loopRouteId, s5, Trip.TripType.MORNING, 5, LocalTime.of(7, 40), LocalTime.of(16, 40));

        Long loopStudent = testData.createStudent(collegeId, "PL01", true);
        String loopJwt = testData.studentToken(loopStudent, collegeId);
        testData.addStudentRoutePref(loopStudent, loopRouteId, s5, Trip.TripType.MORNING);
        registerToken(loopJwt, "tok-loop", "en");

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(loopRouteId, today, LocalTime.of(0, 0), LocalTime.of(23, 59), null, null, true);
        Long tripId = testData.createRunningTrip(loopRouteId, driverId, Trip.TripType.MORNING, Instant.now(testClock).atOffset(java.time.ZoneOffset.UTC));

        // Mark s1 as already arrived so upcoming window is [s2, s3, s4] — s5 is beyond next 3
        jdbcTemplate.update(
            "INSERT INTO stop_arrival (trip_id, stop_id, arrived_at) VALUES (?, ?, NOW())",
            tripId, s1
        );

        // Ping right next to s1 and s5
        locationService.recordDriverPing(tripId, driverId, 13.0801, 80.2701, 8.0, 10.0, Instant.now(testClock).toEpochMilli());
        Thread.sleep(200);

        assertThat(fakeSender.calls).isEmpty();
    }

    @Test
    void groupsTokensByLanguageAndSendsMatchingCopy() throws Exception {
        registerToken(student1Jwt, "tok-en", null); // defaults to "en"
        registerToken(student2Jwt, "tok-ta", "ta");

        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(0, 0), LocalTime.of(23, 59), null, null, true);

        tripService.startTrip(routeId, driverId, "dev-1");
        awaitCalls(2);

        assertThat(fakeSender.calls).hasSize(2);
        assertThat(fakeSender.calls)
            .anySatisfy(c -> {
                assertThat(c.tokens()).containsExactly("tok-en");
                assertThat(c.message().title()).isEqualTo("Bus started");
            })
            .anySatisfy(c -> {
                assertThat(c.tokens()).containsExactly("tok-ta");
                assertThat(c.message().title()).isEqualTo("பேருந்து புறப்பட்டது");
            });
    }

    private void registerToken(String jwt, String token, String language) throws Exception {
        String langField = language != null ? ",\"language\":\"" + language + "\"" : "";
        mockMvc.perform(put("/api/v1/me/device-token")
                .header("Authorization", "Bearer " + jwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + token + "\",\"platform\":\"ANDROID\",\"appVersion\":\"1.0.0\"" + langField + "}"))
            .andExpect(status().isNoContent());
    }

    private void awaitCalls(int expectedCount) throws InterruptedException {
        awaitCondition(() -> fakeSender.calls.size() >= expectedCount);
    }

    private void awaitCondition(java.util.function.BooleanSupplier condition) throws InterruptedException {
        long deadline = System.currentTimeMillis() + 5000L;
        while (System.currentTimeMillis() < deadline) {
            if (condition.getAsBoolean()) {
                return;
            }
            Thread.sleep(25);
        }
    }

    @Test
    void testPushEndpointReturns202SendsLocalizedAndEnforcesRateLimit() throws Exception {
        registerToken(student1Jwt, "tok-test-ta", "ta");

        for (int i = 0; i < 3; i++) {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/me/test-push")
                    .header("Authorization", "Bearer " + student1Jwt))
                .andExpect(status().isAccepted());
        }

        awaitCalls(1);
        assertThat(fakeSender.calls.get(0).message().type()).isEqualTo(PushNotificationService.TYPE_TEST);
        assertThat(fakeSender.calls.get(0).tokens()).containsExactly("tok-test-ta");

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/me/test-push")
                .header("Authorization", "Bearer " + student1Jwt))
            .andExpect(status().isTooManyRequests());
    }
}
