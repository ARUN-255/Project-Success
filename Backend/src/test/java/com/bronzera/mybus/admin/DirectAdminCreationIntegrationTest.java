package com.bronzera.mybus.admin;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DirectAdminCreationIntegrationTest extends IntegrationTestBase {

    private Long collegeId;
    private String ownerJwt;
    private String adminJwt;

    @BeforeEach
    void setUp() {
        collegeId = testData.createCollege("Direct Admin College", "direct.edu");
        Long ownerId = testData.createAdmin(null, "owner@direct.edu", true);
        Long existingAdminId = testData.createAdmin(collegeId, "existing@direct.edu", false);
        ownerJwt = testData.ownerToken(ownerId);
        adminJwt = testData.adminToken(existingAdminId, collegeId);
    }

    @Test
    void ownerCanDirectlyCreateAdmin_andNewAdminCanLogIn() throws Exception {
        String createBody = """
            {
              "collegeId": %d,
              "email": "directnew@direct.edu",
              "password": "StrongPassword123!",
              "owner": false
            }
            """.formatted(collegeId);

        mockMvc.perform(post("/api/v1/admins")
                .header("Authorization", "Bearer " + ownerJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content(createBody))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.email").value("directnew@direct.edu"))
            .andExpect(jsonPath("$.collegeId").value(collegeId))
            .andExpect(jsonPath("$.owner").value(false))
            .andExpect(jsonPath("$.active").value(true));

        // Duplicate email rejected with 409
        mockMvc.perform(post("/api/v1/admins")
                .header("Authorization", "Bearer " + ownerJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content(createBody))
            .andExpect(status().isConflict());

        // Newly created admin can log in immediately without an invite code
        mockMvc.perform(post("/api/v1/auth/admin/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"directnew@direct.edu\",\"password\":\"StrongPassword123!\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isString());
    }

    @Test
    void regularAdminCannotDirectlyCreateAdmin() throws Exception {
        String createBody = """
            {
              "collegeId": %d,
              "email": "unauthorized@direct.edu",
              "password": "StrongPassword123!",
              "owner": false
            }
            """.formatted(collegeId);

        mockMvc.perform(post("/api/v1/admins")
                .header("Authorization", "Bearer " + adminJwt)
                .contentType(MediaType.APPLICATION_JSON)
                .content(createBody))
            .andExpect(status().isForbidden());
    }
}
