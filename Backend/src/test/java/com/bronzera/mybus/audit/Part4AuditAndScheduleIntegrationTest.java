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
}
