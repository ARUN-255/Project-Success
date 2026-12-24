package com.bronzera.mybus.auth;

import com.bronzera.mybus.driver.Driver;
import com.bronzera.mybus.driver.DriverRepository;
import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import java.time.OffsetDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DriverGoogleLockoutTest extends IntegrationTestBase {

    @Autowired
    private DriverRepository driverRepository;

    @Test
    void verifyDriverGoogle_rejectsDriverLockedByBadPasswordsUntilLockoutExpires() throws Exception {
        Long collegeId = testData.createCollege("Google Lock College", "glock.edu");
        Long driverId = testData.createDriver(collegeId, "drv-glock", "drv-glock@glock.edu", "dev-glock");

        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/v1/auth/driver/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"loginId\":\"drv-glock\",\"password\":\"wrong-pass\",\"deviceId\":\"dev-glock\"}"))
                    .andExpect(status().isUnauthorized());
        }

        Driver locked = driverRepository.findById(driverId).orElseThrow();
        assertEquals(5, locked.getFailedAttempts());
        assertNotNull(locked.getLockedUntil());

        when(googleTokenVerifier.verify("locked-google-token"))
                .thenReturn(new GoogleTokenVerifier.GoogleTokenInfo("drv-glock@glock.edu", "true", "test-google-client-id"));

        mockMvc.perform(post("/api/v1/auth/driver/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"locked-google-token\",\"deviceId\":\"dev-glock\"}"))
                .andExpect(status().isTooManyRequests());

        Driver stillLocked = driverRepository.findById(driverId).orElseThrow();
        assertEquals(5, stillLocked.getFailedAttempts(), "Google login must not clear failedAttempts while locked");
        assertNotNull(stillLocked.getLockedUntil(), "Google login must not clear lockedUntil while locked");

        stillLocked.setLockedUntil(OffsetDateTime.now(testClock).minusMinutes(1));
        driverRepository.save(stillLocked);

        mockMvc.perform(post("/api/v1/auth/driver/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"locked-google-token\",\"deviceId\":\"dev-glock\"}"))
                .andExpect(status().isOk());
    }
}
