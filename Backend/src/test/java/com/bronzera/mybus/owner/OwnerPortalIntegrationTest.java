package com.bronzera.mybus.owner;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OwnerPortalIntegrationTest extends IntegrationTestBase {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void nonOwnerAdminGets403OnOwnerEndpointsAndCollegeMutations() throws Exception {
        Long collegeId = testData.createCollege("Alpha College", "alpha.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@alpha.edu", false);
        String adminToken = testData.adminToken(adminId, collegeId);

        mockMvc.perform(get("/api/v1/owner/dashboard").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/owner/invite-codes").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/owner/invite-codes").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/owner/access-requests").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/colleges")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Beta","emailDomain":"beta.edu","timezone":"Asia/Kolkata"}
                                """))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/colleges/" + collegeId + "/active")
                        .param("active", "false")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void ownerCrudForCollegesAdminsDashboardAndInviteCodeFlow() throws Exception {
        Long ownerId = testData.createAdmin(null, "owner@bronzera.io", true);
        String ownerToken = testData.ownerToken(ownerId);

        // 1. Create college with timezone
        MvcResult colRes = mockMvc.perform(post("/api/v1/colleges")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Gamma Tech","emailDomain":"gamma.edu","timezone":"Asia/Kolkata"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.timezone").value("Asia/Kolkata"))
                .andExpect(jsonPath("$.active").value(true))
                .andReturn();
        Long collegeId = mapper.readTree(colRes.getResponse().getContentAsString()).get("id").asLong();

        // 2. Edit college & toggle active
        mockMvc.perform(patch("/api/v1/colleges/" + collegeId)
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Gamma Institute","timezone":"UTC"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Gamma Institute"))
                .andExpect(jsonPath("$.timezone").value("UTC"));

        mockMvc.perform(patch("/api/v1/colleges/" + collegeId + "/active")
                        .param("active", "false")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        // 3. Create admin & owner password reset without currentPassword
        MvcResult admRes = mockMvc.perform(post("/api/v1/admins")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"collegeId":%d,"email":"ops@gamma.edu","password":"InitialPassword1!","owner":false}
                                """.formatted(collegeId)))
                .andExpect(status().isCreated())
                .andReturn();
        Long createdAdminId = mapper.readTree(admRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/v1/admins/" + createdAdminId + "/reset-password")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"newPassword":"NewOwnerResetPassword1!"}
                                """))
                .andExpect(status().isOk());

        // 4. Cross-college dashboard aggregates
        testData.createBus(collegeId, "G1");
        testData.createDriver(collegeId, "drv-g1", "drv@gamma.edu", "dev-1");
        testData.createStudent(collegeId, "GAM001", true);

        mockMvc.perform(get("/api/v1/owner/dashboard").header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalColleges").value(1))
                .andExpect(jsonPath("$.totalActiveBuses").value(1))
                .andExpect(jsonPath("$.totalActiveDrivers").value(1))
                .andExpect(jsonPath("$.totalActiveStudents").value(1));

        // 5. 6-character invite code signup -> approve -> login
        MvcResult codeRes = mockMvc.perform(post("/api/v1/owner/invite-codes")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isCreated())
                .andReturn();
        String inviteCode = mapper.readTree(codeRes.getResponse().getContentAsString()).get("code").asText();
        assertThat(inviteCode).hasSize(6);

        MvcResult reqRes = mockMvc.perform(post("/api/v1/auth/admin/request-access")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"collegeId":%d,"email":"newadmin@gamma.edu","name":"New Admin","password":"StrongPassword1!","inviteCode":"%s"}
                                """.formatted(collegeId, inviteCode)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();
        Long requestId = mapper.readTree(reqRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/v1/owner/access-requests/" + requestId + "/approve")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        mockMvc.perform(post("/api/v1/auth/admin/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"newadmin@gamma.edu","password":"StrongPassword1!"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }
}
