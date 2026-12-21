package com.bronzera.mybus.auth;

import com.bronzera.mybus.support.IntegrationTestBase;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

class OtpConcurrencySecurityTest extends IntegrationTestBase {

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void concurrentVerifyOtp_allowsExactlyOneWinner() throws Exception {
        Long collegeId = testData.createCollege("OTP Race College", "otprace.edu");
        testData.createDriver(collegeId, "drv-otp", "drv-otp@otprace.edu", "dev-otp");

        String email = "drv-otp@otprace.edu";
        String rawCode = "123456";
        String hash = passwordEncoder.encode(rawCode);
        OffsetDateTime expires = OffsetDateTime.now(testClock).plusMinutes(10);

        transactionTemplate.executeWithoutResult(status ->
                entityManager.createNativeQuery(
                                "INSERT INTO email_otp (email, code_hash, expires_at, attempts, created_at) "
                                        + "VALUES (:email, :hash, :expires, 0, :now)")
                        .setParameter("email", email)
                        .setParameter("hash", hash)
                        .setParameter("expires", expires)
                        .setParameter("now", OffsetDateTime.now(testClock))
                        .executeUpdate()
        );

        String body = "{\"email\":\"" + email + "\",\"code\":\"" + rawCode + "\",\"deviceId\":\"dev-otp\"}";
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<MvcResult> f1 = pool.submit(() -> {
                ready.countDown();
                start.await(5, TimeUnit.SECONDS);
                return mockMvc.perform(post("/api/v1/auth/driver/verify-otp")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                        .andReturn();
            });
            Future<MvcResult> f2 = pool.submit(() -> {
                ready.countDown();
                start.await(5, TimeUnit.SECONDS);
                return mockMvc.perform(post("/api/v1/auth/driver/verify-otp")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                        .andReturn();
            });

            ready.await(5, TimeUnit.SECONDS);
            start.countDown();

            List<Integer> sorted = List.of(
                    f1.get(15, TimeUnit.SECONDS).getResponse().getStatus(),
                    f2.get(15, TimeUnit.SECONDS).getResponse().getStatus()
            ).stream().sorted().toList();

            assertEquals(List.of(200, 400), sorted, "Expected one 200 OK and one 400 Bad Request, got " + sorted);

            Number remaining = (Number) entityManager.createNativeQuery(
                            "SELECT COUNT(*) FROM email_otp WHERE email = :email")
                    .setParameter("email", email)
                    .getSingleResult();
            assertEquals(0L, remaining.longValue(), "OTP row should be consumed");
        } finally {
            pool.shutdownNow();
        }
    }
}
