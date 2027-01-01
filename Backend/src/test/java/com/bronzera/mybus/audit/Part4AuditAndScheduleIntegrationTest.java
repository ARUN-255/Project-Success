package com.bronzera.mybus.audit;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class Part4AuditAndScheduleIntegrationTest extends IntegrationTestBase {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void ownerBulkScheduleWithoutCollegeId_succeedsAndLogsResourceCollegeId() throws Exception {
        Long collegeId = testData.createCollege("Owner Bulk College", "ownerbulk.edu");
        Long busId = testData.createBus(collegeId, "101");
        Long routeId = testData.createRoute(busId, "Route 101");
        Long ownerId = testData.createAdmin(null, "owner-p4@bronzera.com", true);
        String ownerToken = testData.ownerToken(ownerId);

        String today = LocalDate.now(testClock).toString();
        String body = """
                {
                  "routeIds": [%d],
                  "days": [{
                    "runDate": "%s",
                    "morningStart": "07:30:00",
                    "morningEnd": "09:00:00",
                    "running": true
                  }]
                }
                """.formatted(routeId, today);

        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());

        Long loggedCollegeId = jdbcTemplate.queryForObject(
                "SELECT college_id FROM admin_audit_log WHERE action_type = 'SCHEDULE_BULK_UPSERTED' ORDER BY id DESC LIMIT 1",
                Long.class
        );
        assertEquals(collegeId, loggedCollegeId, "Expected resource collegeId on owner bulk schedule audit entry");
    }

    @Test
    void adminLinkEmail_writesAuditEntry() throws Exception {
        Long collegeId = testData.createCollege("Link Email College", "linkemail.edu");
        Long adminId = testData.createAdmin(collegeId, "admin-p4@linkemail.edu", false);
        Long studentId = testData.createStudent(collegeId, "REG-P4-1", false);
        String adminToken = testData.adminToken(adminId, collegeId);

        mockMvc.perform(post("/api/v1/students/{id}/admin-link-email", studentId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"collegeEmail\":\"p4student@linkemail.edu\"}"))
                .andExpect(status().isOk());

        Long loggedCollegeId = jdbcTemplate.queryForObject(
                "SELECT college_id FROM admin_audit_log WHERE action_type = 'STUDENT_EMAIL_LINKED' ORDER BY id DESC LIMIT 1",
                Long.class
        );
        assertEquals(collegeId, loggedCollegeId);
    }

    @Test
    void ownerDeleteAnnouncement_logsResourceCollegeId() throws Exception {
        Long collegeId = testData.createCollege("Ann College", "annp4.edu");
        Long ownerId = testData.createAdmin(null, "owner-ann@bronzera.com", true);
        String ownerToken = testData.ownerToken(ownerId);

        String createResp = mockMvc.perform(post("/api/v1/announcements")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"collegeId\":" + collegeId + ",\"title\":\"Notice\",\"body\":\"Test body\"}"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        Long annId = Long.parseLong(createResp.replaceAll(".*\"id\"\\s*:\\s*(\\d+).*", "$1"));

        mockMvc.perform(delete("/api/v1/announcements/{id}", annId)
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isNoContent());

        Long loggedCollegeId = jdbcTemplate.queryForObject(
                "SELECT college_id FROM admin_audit_log WHERE action_type = 'ANNOUNCEMENT_DELETED' ORDER BY id DESC LIMIT 1",
                Long.class
        );
        assertEquals(collegeId, loggedCollegeId, "Expected resource collegeId on owner delete announcement audit entry");
    }

    @Test
    void deleteSingleRouteSchedule_removesExistingRow_isNoOpWhenMissing_checks404AndTenant() throws Exception {
        Long collegeA = testData.createCollege("Sched Del A", "scheddela.edu");
        Long collegeB = testData.createCollege("Sched Del B", "scheddelb.edu");
        Long busA = testData.createBus(collegeA, "SD-1");
        Long routeA = testData.createRoute(busA, "Route SD-1");
        Long adminA = testData.createAdmin(collegeA, "admin-sda@scheddela.edu", false);
        Long adminB = testData.createAdmin(collegeB, "admin-sdb@scheddelb.edu", false);
        String tokenA = testData.adminToken(adminA, collegeA);
        String tokenB = testData.adminToken(adminB, collegeB);
        String day = LocalDate.now(testClock).toString();

        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "routeIds": [%d],
                                  "days": [{
                                    "runDate": "%s",
                                    "morningStart": "07:30:00",
                                    "morningEnd": "09:00:00",
                                    "running": true
                                  }]
                                }
                                """.formatted(routeA, day)))
                .andExpect(status().isOk());

        // Cross-tenant delete denied and row preserved
        mockMvc.perform(delete("/api/v1/routes/{routeId}/schedule/{date}", routeA, day)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isForbidden());
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM run_schedule WHERE route_id = ? AND run_date = ?::date",
                Integer.class, routeA, day));

        // Unknown route -> 404
        mockMvc.perform(delete("/api/v1/routes/{routeId}/schedule/{date}", 999999L, day)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Delete existing row -> 204 and row removed
        mockMvc.perform(delete("/api/v1/routes/{routeId}/schedule/{date}", routeA, day)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNoContent());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM run_schedule WHERE route_id = ? AND run_date = ?::date",
                Integer.class, routeA, day));

        // Delete missing row -> safe 204 no-op
        mockMvc.perform(delete("/api/v1/routes/{routeId}/schedule/{date}", routeA, day)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNoContent());
    }

    @Test
    void bulkDeleteSchedules_supportsExplicitAndCollegeRoutes_checksTenantAndLogsAudit() throws Exception {
        Long collegeA = testData.createCollege("Bulk Del A", "bulkdela.edu");
        Long collegeB = testData.createCollege("Bulk Del B", "bulkdelb.edu");
        Long busA = testData.createBus(collegeA, "BD-1");
        Long busA2 = testData.createBus(collegeA, "BD-2");
        Long routeA1 = testData.createRoute(busA, "Route BD-1");
        Long routeA2 = testData.createRoute(busA2, "Route BD-2");
        Long adminA = testData.createAdmin(collegeA, "admin-bda@bulkdela.edu", false);
        Long adminB = testData.createAdmin(collegeB, "admin-bdb@bulkdelb.edu", false);
        String tokenA = testData.adminToken(adminA, collegeA);
        String tokenB = testData.adminToken(adminB, collegeB);
        String day1 = LocalDate.now(testClock).toString();
        String day2 = LocalDate.now(testClock).plusDays(1).toString();

        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "routeIds": null,
                                  "days": [
                                    { "runDate": "%s", "morningStart": "07:30:00", "morningEnd": "09:00:00", "running": true },
                                    { "runDate": "%s", "running": false, "note": "Holiday" }
                                  ]
                                }
                                """.formatted(day1, day2)))
                .andExpect(status().isOk());

        // Cross-tenant bulk-delete blocked
        mockMvc.perform(post("/api/v1/schedules/bulk-delete")
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeIds\":[" + routeA1 + "],\"dates\":[\"" + day1 + "\"]}"))
                .andExpect(status().isForbidden());

        // Explicit route delete removes only routeA1 day1
        String explicitResp = mockMvc.perform(post("/api/v1/schedules/bulk-delete")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeIds\":[" + routeA1 + "],\"dates\":[\"" + day1 + "\"]}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertEquals(true, explicitResp.contains("\"routesAffected\":1"));
        assertEquals(true, explicitResp.contains("\"datesAffected\":1"));
        assertEquals(true, explicitResp.contains("\"rowsDeleted\":1"));

        // College-resolved delete (routeIds: null) clears remaining rows across active routes
        String allResp = mockMvc.perform(post("/api/v1/schedules/bulk-delete")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeIds\":null,\"dates\":[\"" + day1 + "\",\"" + day2 + "\"]}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertEquals(true, allResp.contains("\"routesAffected\":2"));
        assertEquals(true, allResp.contains("\"rowsDeleted\":3"));

        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM run_schedule WHERE route_id IN (?, ?)",
                Integer.class, routeA1, routeA2));

        Long loggedCollegeId = jdbcTemplate.queryForObject(
                "SELECT college_id FROM admin_audit_log WHERE action_type = 'SCHEDULE_BULK_DELETED' ORDER BY id DESC LIMIT 1",
                Long.class);
        assertEquals(collegeA, loggedCollegeId);
    }
}
