package com.bronzera.mybus.auth;

import com.bronzera.mybus.driver.Driver;
import com.bronzera.mybus.driver.DriverRepository;
import com.bronzera.mybus.support.IntegrationTestBase;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DriverOtpLockoutTest extends IntegrationTestBase {

    @Autowired
    private DriverRepository driverRepository;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void verifyDriverOtp_rejectsLockedDriverWith429AndPreservesOtp() throws Exception {
        Long collegeId = testData.createCollege("Lockout College", "lockout.edu");
        Long driverId = testData.createDriver(collegeId, "drv-lock", "drv-lock@lockout.edu", "dev-lock");

        Driver driver = driverRepository.findById(driverId).orElseThrow();
        driver.setFailedAttempts(5);
        driver.setLockedUntil(OffsetDateTime.now(testClock).plusMinutes(15));
        driverRepository.save(driver);

        String email = "drv-lock@lockout.edu";
        String rawCode = "654321";
        String hash = passwordEncoder.encode(rawCode);
        transactionTemplate.executeWithoutResult(status ->
                entityManager.createNativeQuery(
                                "INSERT INTO email_otp (email, code_hash, expires_at, attempts, created_at) "
                                        + "VALUES (:email, :hash, :expires, 0, :now)")
                        .setParameter("email", email)
                        .setParameter("hash", hash)
                        .setParameter("expires", OffsetDateTime.now(testClock).plusMinutes(10))
                        .setParameter("now", OffsetDateTime.now(testClock))
                        .executeUpdate()
        );

        mockMvc.perform(post("/api/v1/auth/driver/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"code\":\"" + rawCode + "\",\"deviceId\":\"dev-lock\"}"))
                .andExpect(status().isTooManyRequests());

        Number remaining = (Number) entityManager.createNativeQuery(
                        "SELECT COUNT(*) FROM email_otp WHERE email = :email")
                .setParameter("email", email)
                .getSingleResult();
        assertEquals(1L, remaining.longValue(), "OTP must not be consumed while driver is locked");
    }
}
