package com.bronzera.mybus.announcement;

import com.bronzera.mybus.push.PushMessage;
import com.bronzera.mybus.push.PushNotificationService;
import com.bronzera.mybus.push.PushSender;
import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AnnouncementIntegrationTest extends IntegrationTestBase {

    @MockitoBean
    private PushSender pushSender;

    @Autowired
    private PushNotificationService pushNotificationService;

    @Test
    void tenantIsolationValidationExpiryAndStudentFiltering() throws Exception {
        Long collegeA = testData.createCollege("College A", "collegea.edu");
        Long collegeB = testData.createCollege("College B", "collegeb.edu");
        Long adminA = testData.createAdmin(collegeA, "admin@collegea.edu", false);
        Long adminB = testData.createAdmin(collegeB, "admin@collegeb.edu", false);
        Long busA = testData.createBus(collegeA, "BUS-1");
        Long routeA1 = testData.createRoute(busA, "Route 1");
        Long routeA2 = testData.createRoute(busA, "Route 2");
        Long stopA1 = testData.createStop(collegeA, "Main Gate", 13.0, 80.0);
        Long studentA = testData.createStudent(collegeA, "REG-1", false);
        testData.addStudentRoutePref(studentA, routeA1, stopA1, Trip.TripType.MORNING);

        String adminAToken = testData.adminToken(adminA, collegeA);
        String adminBToken = testData.adminToken(adminB, collegeB);
        String studentAToken = testData.studentToken(studentA, collegeA);

        // HTML rejected
        mockMvc.perform(post("/api/v1/announcements")
                        .header("Authorization", "Bearer " + adminAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"<b>Hello</b>","body":"Plain message"}
                                """))
                .andExpect(status().isBadRequest());

        // Title > 80 rejected
        mockMvc.perform(post("/api/v1/announcements")
                        .header("Authorization", "Bearer " + adminAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"" + "A".repeat(81) + "\",\"body\":\"Ok\"}"))
                .andExpect(status().isBadRequest());

        // Expiry < 1 hour rejected
        String tooSoon = OffsetDateTime.now(testClock).plusMinutes(10).toString();
        mockMvc.perform(post("/api/v1/announcements")
                        .header("Authorization", "Bearer " + adminAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Soon\",\"body\":\"Ok\",\"expiresAt\":\"" + tooSoon + "\"}"))
                .andExpect(status().isBadRequest());

        // College B admin cannot post to College A route
        mockMvc.perform(post("/api/v1/announcements")
                        .header("Authorization", "Bearer " + adminBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":" + routeA1 + ",\"title\":\"Cross\",\"body\":\"Nope\"}"))
                .andExpect(status().isForbidden());

        // Create college-wide announcement with Tamil text
        mockMvc.perform(post("/api/v1/announcements")
                        .header("Authorization", "Bearer " + adminAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title":"Holiday Notice",
                                  "body":"No buses tomorrow",
                                  "titleTa":"விடுமுறை அறிவிப்பு",
                                  "bodyTa":"நாளை பேருந்து இல்லை",
                                  "severity":"WARNING"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.severity").value("WARNING"));

        // Create route-specific announcement for Route 2 (student is on Route 1)
        mockMvc.perform(post("/api/v1/announcements")
                        .header("Authorization", "Bearer " + adminAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":" + routeA2 + ",\"title\":\"Route 2 Delay\",\"body\":\"10 min late\"}"))
                .andExpect(status().isCreated());

        // Student sees only college-wide announcement, localized in Tamil
        mockMvc.perform(get("/api/v1/me/announcements")
                        .param("lang", "ta")
                        .header("Authorization", "Bearer " + studentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].title").value("விடுமுறை அறிவிப்பு"));

        // Admin recipient count for whole college = 1, for Route 2 = 0
        mockMvc.perform(get("/api/v1/announcements/recipient-count")
                        .header("Authorization", "Bearer " + adminAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(1));

        mockMvc.perform(get("/api/v1/announcements/recipient-count")
                        .param("routeId", String.valueOf(routeA2))
                        .header("Authorization", "Bearer " + adminAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(0));

        // Admin B cannot delete Admin A's announcement
        Long createdId = jdbcTemplate.queryForObject(
                "SELECT id FROM announcement WHERE title = 'Holiday Notice'", Long.class);
        mockMvc.perform(delete("/api/v1/announcements/" + createdId)
                        .header("Authorization", "Bearer " + adminBToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void pushFanOutRespectsNotificationPrefAndDeduplicates() throws Exception {
        reset(pushSender);
        when(pushSender.send(any(List.class), any(PushMessage.class)))
                .thenReturn(new PushSender.SendResult(1, 0, List.of()));

        Long college = testData.createCollege("Push College", "push.edu");
        Long admin = testData.createAdmin(college, "admin@push.edu", false);
        Long studentOn = testData.createStudent(college, "PUSH-1", false);
        Long studentOff = testData.createStudent(college, "PUSH-2", false);

        jdbcTemplate.update(
                "INSERT INTO device_token (student_id, token, platform, language) VALUES (?, ?, 'ANDROID', 'ta')",
                studentOn, "tok-on-ta"
        );
        jdbcTemplate.update(
                "INSERT INTO device_token (student_id, token, platform, language) VALUES (?, ?, 'ANDROID', 'en')",
                studentOff, "tok-off-en"
        );

        String offToken = testData.studentToken(studentOff, college);
        mockMvc.perform(patch("/api/v1/me/notification-prefs")
                        .header("Authorization", "Bearer " + offToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notifyAnnouncements\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notifyAnnouncements").value(false));

        String adminToken = testData.adminToken(admin, college);
        mockMvc.perform(post("/api/v1/announcements")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title":"Exam Special",
                                  "body":"Evening bus at 5 PM",
                                  "titleTa":"தேர்வு சிறப்பு",
                                  "bodyTa":"மாலை பேருந்து 5 மணிக்கு"
                                }
                                """))
                .andExpect(status().isCreated());

        verify(pushSender, timeout(3000).times(1)).send(
                argThat((List<String> tokens) -> tokens != null && tokens.equals(List.of("tok-on-ta"))),
                argThat((PushMessage msg) -> msg != null && "announcement".equals(msg.type())
                        && "தேர்வு சிறப்பு".equals(msg.title())
                        && msg.data().containsKey("announcementId"))
        );

        // Retry with same announcementId is deduplicated
        Long id = jdbcTemplate.queryForObject("SELECT id FROM announcement LIMIT 1", Long.class);
        pushNotificationService.notifyAnnouncement(
                id, college, null, "Exam Special", "Evening bus at 5 PM", "தேர்வு சிறப்பு", "மாலை பேருந்து 5 மணிக்கு"
        );
        Thread.sleep(300);
        verify(pushSender, times(1)).send(any(List.class), any(PushMessage.class));
    }
}
