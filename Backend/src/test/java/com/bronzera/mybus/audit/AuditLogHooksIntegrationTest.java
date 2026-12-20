package com.bronzera.mybus.audit;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuditLogHooksIntegrationTest extends IntegrationTestBase {

    private int countAction(String actionType) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM admin_audit_log WHERE action_type = ?",
                Integer.class,
                actionType
        );
        return count != null ? count : 0;
    }

    @Test
    void logsStudentCreateEditAndDeactivate() throws Exception {
        Long collegeId = testData.createCollege("Audit College", "audit.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@audit.edu", false);
        String token = testData.adminToken(adminId, collegeId);

        mockMvc.perform(post("/api/v1/students")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"regNo":"AUD001","name":"Test Student","address":"Hostel","department":"CSE","year":2,"dob":"2004-05-10","collegeEmail":"audit.student@audit.edu"}
                                """))
                .andExpect(status().isCreated());
        assertThat(countAction("STUDENT_CREATED")).isEqualTo(1);

        Long studentId = jdbcTemplate.queryForObject("SELECT id FROM student WHERE reg_no = 'AUD001'", Long.class);

        mockMvc.perform(patch("/api/v1/students/" + studentId + "/share-location")
                        .param("allowed", "false")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        assertThat(countAction("STUDENT_SHARE_LOCATION_UPDATED")).isEqualTo(1);

        mockMvc.perform(patch("/api/v1/students/" + studentId + "/active")
                        .param("active", "false")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        assertThat(countAction("STUDENT_DEACTIVATED")).isEqualTo(1);
    }

    @Test
    void logsRouteAndStopCreateAndEdit() throws Exception {
        Long collegeId = testData.createCollege("Audit Route College", "audroute.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@audroute.edu", false);
        Long busId = testData.createBus(collegeId, "R1");
        String token = testData.adminToken(adminId, collegeId);

        mockMvc.perform(post("/api/v1/routes/stops")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Main Gate","latitude":13.0827,"longitude":80.2707}
                                """))
                .andExpect(status().isCreated());
        assertThat(countAction("STOP_CREATED")).isEqualTo(1);

        Long stopId = jdbcTemplate.queryForObject("SELECT id FROM stop WHERE name = 'Main Gate'", Long.class);

        mockMvc.perform(patch("/api/v1/routes/stops/" + stopId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Main Gate East"}
                                """))
                .andExpect(status().isOk());
        assertThat(countAction("STOP_UPDATED")).isEqualTo(1);

        mockMvc.perform(post("/api/v1/routes")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"busId":%d,"name":"North Loop","stops":[{"stopId":%d,"morningTime":"07:30","eveningTime":"17:00"}]}
                                """.formatted(busId, stopId)))
                .andExpect(status().isCreated());
        assertThat(countAction("ROUTE_CREATED")).isEqualTo(1);

        Long routeId = jdbcTemplate.queryForObject("SELECT id FROM route WHERE name = 'North Loop'", Long.class);

        mockMvc.perform(patch("/api/v1/routes/" + routeId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"North Loop Updated","active":true}
                                """))
                .andExpect(status().isOk());
        assertThat(countAction("ROUTE_UPDATED")).isEqualTo(1);

        Long stop2Id = testData.createStop(collegeId, "Central Depot", 13.0900, 80.2800);
        mockMvc.perform(put("/api/v1/routes/" + routeId + "/stops")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"tripType":"MORNING","stops":[{"stopId":%d,"time":"07:45"},{"stopId":%d,"time":"08:15"}]}
                                """.formatted(stopId, stop2Id)))
                .andExpect(status().isOk());
        assertThat(countAction("ROUTE_STOPS_REPLACED")).isEqualTo(1);
    }

    @Test
    void logsScheduleChanges() throws Exception {
        Long collegeId = testData.createCollege("Audit Sched College", "audsched.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@audsched.edu", false);
        Long busId = testData.createBus(collegeId, "S1");
        Long routeId = testData.createRoute(busId, "Sched Route");
        String token = testData.adminToken(adminId, collegeId);
        String today = LocalDate.now(testClock).toString();

        mockMvc.perform(post("/api/v1/schedules")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeId":%d,"days":[{"runDate":"%s","running":true,"morningStart":"07:00","morningEnd":"09:00"}]}
                                """.formatted(routeId, today)))
                .andExpect(status().isOk());
        assertThat(countAction("SCHEDULE_UPSERTED")).isEqualTo(1);

        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"routeIds":[%d],"days":[{"runDate":"%s","running":false,"note":"Holiday"}]}
                                """.formatted(routeId, today)))
                .andExpect(status().isOk());
        assertThat(countAction("SCHEDULE_BULK_UPSERTED")).isEqualTo(1);
    }

    @Test
    void logsAnnouncementCreateAndDelete() throws Exception {
        Long collegeId = testData.createCollege("Audit Ann College", "audann.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@audann.edu", false);
        String token = testData.adminToken(adminId, collegeId);

        mockMvc.perform(post("/api/v1/announcements")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Delay Notice","body":"Bus delayed 10 min","severity":"INFO"}
                                """))
                .andExpect(status().isCreated());
        assertThat(countAction("ANNOUNCEMENT_CREATED")).isEqualTo(1);

        Long annId = jdbcTemplate.queryForObject("SELECT id FROM announcement WHERE title = 'Delay Notice'", Long.class);

        mockMvc.perform(delete("/api/v1/announcements/" + annId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
        assertThat(countAction("ANNOUNCEMENT_DELETED")).isEqualTo(1);
    }
}
