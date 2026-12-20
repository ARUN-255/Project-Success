package com.bronzera.mybus.student;

import com.bronzera.mybus.auth.JwtService;
import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class StudentResetRevocationIntegrationTest extends IntegrationTestBase {

    @Autowired
    private JwtService jwtService;

    @Test
    void resettingStudentRevokesPreviouslyIssuedTokenImmediately() throws Exception {
        Long collegeId = testData.createCollege("Reset College", "reset.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@reset.edu", false);
        Long studentId = testData.createStudent(collegeId, "REG-RST-1", false);

        String adminToken = jwtService.generateToken(adminId, "ADMIN", collegeId, null, 0);
        String oldStudentToken = jwtService.generateToken(studentId, "STUDENT", collegeId, null, 0);

        mockMvc.perform(get("/api/v1/me/route-pref")
                        .header("Authorization", "Bearer " + oldStudentToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/students/{id}/reset", studentId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/me/route-pref")
                        .header("Authorization", "Bearer " + oldStudentToken))
                .andExpect(status().isUnauthorized());
    }
}
