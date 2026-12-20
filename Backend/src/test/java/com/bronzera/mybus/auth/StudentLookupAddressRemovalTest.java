package com.bronzera.mybus.auth;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class StudentLookupAddressRemovalTest extends IntegrationTestBase {

    @Test
    void studentLookupResponseDoesNotExposeAddress() throws Exception {
        Long collegeId = testData.createCollege("Lookup Privacy College", "lookup.edu");
        testData.createStudent(collegeId, "REG-PRIV-1", false);

        mockMvc.perform(post("/api/v1/auth/student/lookup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "collegeId": %d,
                                  "regNo": "REG-PRIV-1",
                                  "dob": "2004-05-10"
                                }
                                """.formatted(collegeId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lookupToken").isNotEmpty())
                .andExpect(jsonPath("$.regNo").value("REG-PRIV-1"))
                .andExpect(jsonPath("$.emailDomain").value("lookup.edu"))
                .andExpect(jsonPath("$.address").doesNotExist());
    }
}
