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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DriverMustChangePasswordLoginTest extends IntegrationTestBase {

    @Autowired
    private DriverRepository driverRepository;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void verifyDriverOtp_returnsActualMustChangePasswordFlagFromDb() throws Exception {
        Long collegeId = testData.createCollege("MCP College", "mcp.edu");
        Long driverId = testData.createDriver(collegeId, "drv-mcp", "drv-mcp@mcp.edu", "dev-mcp");

        Driver driver = driverRepository.findById(driverId).orElseThrow();
        driver.setMustChangePassword(true);
        driverRepository.save(driver);

        String email = "drv-mcp@mcp.edu";
        String rawCode = "246810";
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
                        .content("{\"email\":\"" + email + "\",\"code\":\"" + rawCode + "\",\"deviceId\":\"dev-mcp\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(true));
    }
}
