package com.bronzera.mybus.owner;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RequestAccessRateLimitIntegrationTest extends IntegrationTestBase {

    private Long collegeId;

    @BeforeEach
    void setUp() {
        collegeId = testData.createCollege("Rate Limit College", "rl.edu");
    }

    private String payload(String email) {
        return """
            {
              "collegeId": %d,
              "email": "%s",
              "name": "Test Admin",
              "password": "password123",
              "inviteCode": "BAD123"
            }
            """.formatted(collegeId, email);
    }

    @Test
    void requestAccess_rateLimitsPerEmailAfter5AttemptsPerHour() throws Exception {
        for (int i = 0; i < 5; i++) {
            final String ip = "10.0.0." + (i + 1);
            mockMvc.perform(post("/api/v1/auth/admin/request-access")
                    .with(req -> { req.setRemoteAddr(ip); return req; })
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(payload("repeat@rl.edu")))
                .andExpect(status().isBadRequest());
        }

        mockMvc.perform(post("/api/v1/auth/admin/request-access")
                .with(req -> { req.setRemoteAddr("10.0.0.99"); return req; })
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload("repeat@rl.edu")))
            .andExpect(status().isTooManyRequests())
            .andExpect(header().string("Retry-After", notNullValue()));
    }

    @Test
    void requestAccess_rateLimitsPerIpAfter10AttemptsPerHour() throws Exception {
        for (int i = 0; i < 10; i++) {
            mockMvc.perform(post("/api/v1/auth/admin/request-access")
                    .with(req -> { req.setRemoteAddr("203.0.113.5"); return req; })
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(payload("user" + i + "@rl.edu")))
                .andExpect(status().isBadRequest());
        }

        mockMvc.perform(post("/api/v1/auth/admin/request-access")
                .with(req -> { req.setRemoteAddr("203.0.113.5"); return req; })
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload("user11@rl.edu")))
            .andExpect(status().isTooManyRequests())
            .andExpect(header().string("Retry-After", notNullValue()));
    }
}
