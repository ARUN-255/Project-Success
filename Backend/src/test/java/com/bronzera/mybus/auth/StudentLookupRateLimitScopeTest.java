package com.bronzera.mybus.auth;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class StudentLookupRateLimitScopeTest extends IntegrationTestBase {

    @Test
    void lookupRateLimitIsScopedPerCollegeIdAndRegNo() throws Exception {
        Long collegeA = testData.createCollege("Scope College A", "scopea.edu");
        Long collegeB = testData.createCollege("Scope College B", "scopeb.edu");
        testData.createStudent(collegeA, "SAME-001", false);
        testData.createStudent(collegeB, "SAME-001", false);

        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/v1/auth/student/lookup")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"collegeId": %d, "regNo": "SAME-001", "dob": "1999-01-01"}
                                    """.formatted(collegeA)))
                    .andExpect(status().isBadRequest());
        }

        // College A is now rate-limited on SAME-001.
        mockMvc.perform(post("/api/v1/auth/student/lookup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"collegeId": %d, "regNo": "SAME-001", "dob": "2004-05-10"}
                                """.formatted(collegeA)))
                .andExpect(status().isTooManyRequests());

        // College B with the exact same regNo must NOT be blocked.
        mockMvc.perform(post("/api/v1/auth/student/lookup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"collegeId": %d, "regNo": "SAME-001", "dob": "2004-05-10"}
                                """.formatted(collegeB)))
                .andExpect(status().isOk());
    }
}
