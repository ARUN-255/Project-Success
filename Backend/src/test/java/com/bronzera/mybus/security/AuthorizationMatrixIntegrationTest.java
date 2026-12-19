package com.bronzera.mybus.security;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthorizationMatrixIntegrationTest extends IntegrationTestBase {

    @Test
    void enforcesRoleAndTenantBoundariesAcrossSensitiveEndpoints() throws Exception {
        Long collegeA = testData.createCollege("College A", "a.edu");
        Long collegeB = testData.createCollege("College B", "b.edu");

        Long ownerId = testData.createAdmin(null, "owner@test.edu", true);
        Long adminAId = testData.createAdmin(collegeA, "admina@a.edu", false);
        Long adminBId = testData.createAdmin(collegeB, "adminb@b.edu", false);
        Long driverAId = testData.createDriver(collegeA, "drv-a", "drva@a.edu", "dev-a");
        Long studentAId = testData.createStudent(collegeA, "STU-A1", true);
        Long busAId = testData.createBus(collegeA, "101");

        String ownerToken = testData.ownerToken(ownerId);
        String adminAToken = testData.adminToken(adminAId, collegeA);
        String adminBToken = testData.adminToken(adminBId, collegeB);
        String driverAToken = testData.driverToken(driverAId, collegeA, "dev-a");
        String studentAToken = testData.studentToken(studentAId, collegeA);

        // Unauthenticated requests must receive 401
        mockMvc.perform(get("/api/v1/students")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/drivers")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/trips/history")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admins")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/buses")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        // Student cannot access admin/owner endpoints
        mockMvc.perform(get("/api/v1/students").header("Authorization", "Bearer " + studentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/drivers").header("Authorization", "Bearer " + studentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/trips/history").header("Authorization", "Bearer " + studentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/dashboard/live").header("Authorization", "Bearer " + studentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admins").header("Authorization", "Bearer " + studentAToken))
                .andExpect(status().isForbidden());

        // Driver cannot access admin/owner endpoints
        mockMvc.perform(get("/api/v1/students").header("Authorization", "Bearer " + driverAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/drivers").header("Authorization", "Bearer " + driverAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/trips/history").header("Authorization", "Bearer " + driverAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admins").header("Authorization", "Bearer " + driverAToken))
                .andExpect(status().isForbidden());

        // College ADMIN cannot access OWNER-only endpoints
        mockMvc.perform(get("/api/v1/admins").header("Authorization", "Bearer " + adminAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/bug-reports").header("Authorization", "Bearer " + adminAToken))
                .andExpect(status().isForbidden());

        // Cross-college ADMIN cannot mutate or query another college's resources
        mockMvc.perform(patch("/api/v1/buses/" + busAId + "/active")
                        .param("active", "false")
                        .header("Authorization", "Bearer " + adminBToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/buses")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"collegeId\":" + collegeA + ",\"busNumber\":\"999\",\"registrationNumber\":\"TN01X999\",\"busType\":\"NON_AC\"}")
                        .header("Authorization", "Bearer " + adminBToken))
                .andExpect(status().isForbidden());

        // Same-college ADMIN and OWNER can access permitted resources
        mockMvc.perform(get("/api/v1/students").header("Authorization", "Bearer " + adminAToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/drivers").header("Authorization", "Bearer " + adminAToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/trips/history").header("Authorization", "Bearer " + adminAToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/admins").header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/bug-reports").header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk());
    }
}
