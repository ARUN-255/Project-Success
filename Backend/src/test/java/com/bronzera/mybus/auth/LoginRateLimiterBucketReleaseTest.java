package com.bronzera.mybus.auth;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class LoginRateLimiterBucketReleaseTest extends IntegrationTestBase {

    @Autowired
    private StringRedisTemplate redisTemplate;

    @Test
    void releaseAttempt_decrementsReservedBucketEvenAfterWindowRollover() {
        AtomicReference<Instant> now = new AtomicReference<>(Instant.ofEpochSecond(1_700_000_100L));
        Clock mutableClock = new Clock() {
            @Override
            public ZoneId getZone() {
                return ZoneOffset.UTC;
            }
            @Override
            public Clock withZone(ZoneId zone) {
                return this;
            }
            @Override
            public Instant instant() {
                return now.get();
            }
        };

        long windowSeconds = 60L;
        LoginRateLimiter limiter = new LoginRateLimiter(redisTemplate, mutableClock, 5, 100, 300, windowSeconds);
        String ip = "10.88.77.66";
        String id = "rollover@test.edu";

        LoginRateLimiter.Reservation reservation = limiter.checkAndRecord(LoginRateLimiter.Scope.LOGIN, ip, id);
        long oldBucket = reservation.bucket();
        String oldIpKey = "auth:rl:login:ip:" + ip + ":" + oldBucket;
        String oldIdKey = "auth:rl:login:id:" + id + ":" + oldBucket;

        assertEquals("1", redisTemplate.opsForValue().get(oldIpKey));
        assertEquals("1", redisTemplate.opsForValue().get(oldIdKey));

        now.set(now.get().plusSeconds(windowSeconds + 5));
        long newBucket = now.get().getEpochSecond() / windowSeconds;
        String newIpKey = "auth:rl:login:ip:" + ip + ":" + newBucket;
        String newIdKey = "auth:rl:login:id:" + id + ":" + newBucket;

        limiter.releaseAttempt(reservation);

        assertEquals("0", redisTemplate.opsForValue().get(oldIpKey));
        assertEquals("0", redisTemplate.opsForValue().get(oldIdKey));
        assertNull(redisTemplate.opsForValue().get(newIpKey));
        assertNull(redisTemplate.opsForValue().get(newIdKey));
    }
}
