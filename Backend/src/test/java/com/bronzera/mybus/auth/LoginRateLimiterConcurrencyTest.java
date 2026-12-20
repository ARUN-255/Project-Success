package com.bronzera.mybus.auth;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class LoginRateLimiterConcurrencyTest extends IntegrationTestBase {

    @Autowired
    private LoginRateLimiter rateLimiter;

    @Test
    void parallelOtpChecksAllowExactLimitOnly() throws Exception {
        int threads = 20;
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger allowed = new AtomicInteger();
        AtomicInteger rejected = new AtomicInteger();

        ExecutorService pool = Executors.newFixedThreadPool(threads);
        try {
            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    try {
                        start.await();
                        rateLimiter.checkAndRecord(LoginRateLimiter.Scope.OTP, "10.99.0.1", "race-otp@test.edu");
                        allowed.incrementAndGet();
                    } catch (RateLimitExceededException e) {
                        rejected.incrementAndGet();
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                }));
            }
            ready.await();
            start.countDown();
            for (Future<?> f : futures) {
                f.get();
            }
        } finally {
            pool.shutdownNow();
        }

        assertEquals(5, allowed.get(), "Exactly 5 parallel OTP attempts should be allowed");
        assertEquals(15, rejected.get(), "Remaining 15 parallel OTP attempts should be rejected");
    }

    @Test
    void parallelRequestAccessChecksAllowExactLimitOnly() throws Exception {
        int threads = 12;
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger allowed = new AtomicInteger();
        AtomicInteger rejected = new AtomicInteger();

        ExecutorService pool = Executors.newFixedThreadPool(threads);
        try {
            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                final String ip = "10.88.0." + (i + 1);
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    try {
                        start.await();
                        rateLimiter.checkAndRecordRequestAccess(ip, "race-access@test.edu");
                        allowed.incrementAndGet();
                    } catch (RateLimitExceededException e) {
                        rejected.incrementAndGet();
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                }));
            }
            ready.await();
            start.countDown();
            for (Future<?> f : futures) {
                f.get();
            }
        } finally {
            pool.shutdownNow();
        }

        assertEquals(5, allowed.get(), "Exactly 5 parallel request-access attempts per email should be allowed");
        assertEquals(7, rejected.get(), "Remaining 7 parallel request-access attempts should be rejected");
    }

    @Test
    @SuppressWarnings("unchecked")
    void failsClosedWhenRedisIsUnavailable() {
        StringRedisTemplate brokenRedis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(brokenRedis.opsForValue()).thenReturn(valueOps);
        when(valueOps.get(anyString())).thenThrow(new RuntimeException("Redis down"));
        when(brokenRedis.execute(any(), anyList(), any())).thenThrow(new RuntimeException("Redis down"));

        Clock fixed = Clock.fixed(Instant.parse("2026-12-20T10:00:00Z"), ZoneOffset.UTC);
        LoginRateLimiter limiter = new LoginRateLimiter(brokenRedis, fixed, 5, 100, 300, 900);

        ResponseStatusException e1 = assertThrows(ResponseStatusException.class,
                () -> limiter.checkAndRecord(LoginRateLimiter.Scope.OTP, "1.2.3.4", "a@test.edu"));
        assertEquals(503, e1.getStatusCode().value());

        ResponseStatusException e2 = assertThrows(ResponseStatusException.class,
                () -> limiter.checkAllowed(LoginRateLimiter.Scope.LOGIN, "1.2.3.4", "a@test.edu"));
        assertEquals(503, e2.getStatusCode().value());

        ResponseStatusException e3 = assertThrows(ResponseStatusException.class,
                () -> limiter.checkAndRecordRequestAccess("1.2.3.4", "a@test.edu"));
        assertEquals(503, e3.getStatusCode().value());
    }
}
