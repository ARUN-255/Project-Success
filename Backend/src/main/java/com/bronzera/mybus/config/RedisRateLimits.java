package com.bronzera.mybus.config;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;

import java.time.Duration;
import java.util.Collections;

public final class RedisRateLimits {

    private static final DefaultRedisScript<Long> ATOMIC_INCR_WITH_EXPIRE = new DefaultRedisScript<>(
            "local c = redis.call('INCR', KEYS[1]) "
                    + "if c == 1 then redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1])) end "
                    + "return c",
            Long.class
    );

    private RedisRateLimits() {}

    /**
     * Atomically increments a counter key and sets its TTL on first creation.
     */
    public static Long incrementWithExpiry(StringRedisTemplate redisTemplate, String key, Duration ttl) {
        long seconds = Math.max(1L, ttl.toSeconds());
        return redisTemplate.execute(
                ATOMIC_INCR_WITH_EXPIRE,
                Collections.singletonList(key),
                String.valueOf(seconds)
        );
    }
}
