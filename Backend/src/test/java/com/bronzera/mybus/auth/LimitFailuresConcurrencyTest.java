package com.bronzera.mybus.auth;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

class LimitFailuresConcurrencyTest extends IntegrationTestBase {

    @Value("${app.auth.rate-limit.max-identifier-attempts:5}")
    private int maxIdentifierAttempts;

    @Test
    void concurrentWrongPasswordAttemptsAllowExactlyConfiguredLimit() throws Exception {
        int totalRequests = 15;
        String email = "concurrent-rl@test.edu";

        ExecutorService pool = Executors.newFixedThreadPool(totalRequests);
        CountDownLatch ready = new CountDownLatch(totalRequests);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger allowed = new AtomicInteger(0);
        AtomicInteger rateLimited = new AtomicInteger(0);

        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < totalRequests; i++) {
            futures.add(pool.submit(() -> {
                ready.countDown();
                try {
                    start.await(5, TimeUnit.SECONDS);
                    MvcResult result = mockMvc.perform(post("/api/v1/auth/admin/login")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"email\":\"" + email + "\",\"password\":\"wrong-password\"}"))
                            .andReturn();
                    int status = result.getResponse().getStatus();
                    if (status == 429) {
                        rateLimited.incrementAndGet();
                    } else {
                        allowed.incrementAndGet();
                    }
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            }));
        }

        ready.await(5, TimeUnit.SECONDS);
        start.countDown();
        for (Future<?> f : futures) {
            f.get(15, TimeUnit.SECONDS);
        }
        pool.shutdownNow();

        assertEquals(maxIdentifierAttempts, allowed.get(),
                "Exactly maxIdentifierAttempts requests should pass the atomic rate limiter");
        assertEquals(totalRequests - maxIdentifierAttempts, rateLimited.get(),
                "All remaining concurrent requests should receive 429");
    }
}
