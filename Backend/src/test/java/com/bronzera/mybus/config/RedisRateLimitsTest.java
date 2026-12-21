package com.bronzera.mybus.config;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RedisRateLimitsTest extends IntegrationTestBase {

    @Autowired
    private StringRedisTemplate redisTemplate;

    @Test
    void incrementWithExpiry_setsCountAndPositiveTtlAtomically() {
        String key = "test:atomic:rl:key";
        redisTemplate.delete(key);

        Long c1 = RedisRateLimits.incrementWithExpiry(redisTemplate, key, Duration.ofMinutes(10));
        Long c2 = RedisRateLimits.incrementWithExpiry(redisTemplate, key, Duration.ofMinutes(10));
        Long ttlSeconds = redisTemplate.getExpire(key, TimeUnit.SECONDS);

        assertEquals(1L, c1);
        assertEquals(2L, c2);
        assertNotNull(ttlSeconds);
        assertTrue(ttlSeconds > 0 && ttlSeconds <= 600, "Expected positive TTL <= 600s, got " + ttlSeconds);
    }
}
