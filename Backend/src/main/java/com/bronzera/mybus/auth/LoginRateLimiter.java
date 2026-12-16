package com.bronzera.mybus.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.util.Locale;

@Component
public class LoginRateLimiter {

    private static final Logger log = LoggerFactory.getLogger(LoginRateLimiter.class);

    private final StringRedisTemplate redisTemplate;
    private final Clock clock;
    private final int maxAttempts;
    private final long windowSeconds;

    public LoginRateLimiter(
            StringRedisTemplate redisTemplate,
            Clock clock,
            @Value("${app.auth.rate-limit.max-attempts:10}") int maxAttempts,
            @Value("${app.auth.rate-limit.window-seconds:900}") long windowSeconds
    ) {
        this.redisTemplate = redisTemplate;
        this.clock = clock;
        this.maxAttempts = Math.max(1, maxAttempts);
        this.windowSeconds = Math.max(1, windowSeconds);
    }

    public void checkAllowed(String clientIp, String identifier) {
        long bucket = currentBucket();
        try {
            if (isLimitReached(ipKey(clientIp, bucket)) || isLimitReached(idKey(identifier, bucket))) {
                long remaining = windowSeconds - ((clock.millis() / 1000L) % windowSeconds);
                throw new RateLimitExceededException(Math.max(1, remaining));
            }
        } catch (RateLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during login rate-limit check: {}", e.getMessage());
        }
    }

    public void recordAttempt(String clientIp, String identifier) {
        long bucket = currentBucket();
        try {
            incrementKey(ipKey(clientIp, bucket));
            String idKey = idKey(identifier, bucket);
            if (idKey != null) {
                incrementKey(idKey);
            }
        } catch (Exception e) {
            log.warn("Redis unavailable during login rate-limit update: {}", e.getMessage());
        }
    }

    private long currentBucket() {
        return (clock.millis() / 1000L) / windowSeconds;
    }

    private boolean isLimitReached(String key) {
        if (key == null) {
            return false;
        }
        String val = redisTemplate.opsForValue().get(key);
        if (val == null) {
            return false;
        }
        return Long.parseLong(val) >= maxAttempts;
    }

    private void incrementKey(String key) {
        Long count = redisTemplate.opsForValue().increment(key);
        if (count != null && count == 1L) {
            redisTemplate.expire(key, Duration.ofSeconds(windowSeconds));
        }
    }

    private String ipKey(String clientIp, long bucket) {
        String cleanIp = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        return "auth:rl:ip:" + cleanIp + ":" + bucket;
    }

    private String idKey(String identifier, long bucket) {
        if (identifier == null || identifier.isBlank()) {
            return null;
        }
        return "auth:rl:id:" + identifier.trim().toLowerCase(Locale.ROOT) + ":" + bucket;
    }
}
