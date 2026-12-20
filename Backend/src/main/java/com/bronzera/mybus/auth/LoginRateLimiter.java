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

    public enum Scope {
        LOGIN("login"),
        OTP("otp"),
        REQUEST_ACCESS("request_access");

        private final String keyPart;

        Scope(String keyPart) {
            this.keyPart = keyPart;
        }
    }

    private static final Logger log = LoggerFactory.getLogger(LoginRateLimiter.class);

    private final StringRedisTemplate redisTemplate;
    private final Clock clock;
    private final int maxIdentifierAttempts;
    private final int maxIpLoginAttempts;
    private final int maxIpOtpAttempts;
    private final long windowSeconds;

    public LoginRateLimiter(
            StringRedisTemplate redisTemplate,
            Clock clock,
            @Value("${app.auth.rate-limit.max-identifier-attempts:5}") int maxIdentifierAttempts,
            @Value("${app.auth.rate-limit.max-ip-login-attempts:100}") int maxIpLoginAttempts,
            @Value("${app.auth.rate-limit.max-ip-otp-attempts:300}") int maxIpOtpAttempts,
            @Value("${app.auth.rate-limit.window-seconds:900}") long windowSeconds
    ) {
        this.redisTemplate = redisTemplate;
        this.clock = clock;
        this.maxIdentifierAttempts = Math.max(1, maxIdentifierAttempts);
        this.maxIpLoginAttempts = Math.max(1, maxIpLoginAttempts);
        this.maxIpOtpAttempts = Math.max(1, maxIpOtpAttempts);
        this.windowSeconds = Math.max(1, windowSeconds);
    }

    public void checkAllowed(Scope scope, String clientIp, String identifier) {
        long bucket = currentBucket();
        int ipLimit = scope == Scope.OTP ? maxIpOtpAttempts : maxIpLoginAttempts;
        try {
            if (isLimitReached(ipKey(scope, clientIp, bucket), ipLimit)
                    || isLimitReached(idKey(scope, identifier, bucket), maxIdentifierAttempts)) {
                long remaining = windowSeconds - ((clock.millis() / 1000L) % windowSeconds);
                throw new RateLimitExceededException(Math.max(1, remaining));
            }
        } catch (RateLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during login rate-limit check: {}", e.getMessage());
        }
    }

    public void recordAttempt(Scope scope, String clientIp, String identifier) {
        long bucket = currentBucket();
        try {
            incrementKey(ipKey(scope, clientIp, bucket));
            String idKey = idKey(scope, identifier, bucket);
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

    private boolean isLimitReached(String key, int limit) {
        if (key == null) {
            return false;
        }
        String val = redisTemplate.opsForValue().get(key);
        if (val == null) {
            return false;
        }
        return Long.parseLong(val) >= limit;
    }

    private void incrementKey(String key) {
        Long count = redisTemplate.opsForValue().increment(key);
        if (count != null && count == 1L) {
            redisTemplate.expire(key, Duration.ofSeconds(windowSeconds));
        }
    }

    private String ipKey(Scope scope, String clientIp, long bucket) {
        String cleanIp = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        return "auth:rl:" + scope.keyPart + ":ip:" + cleanIp + ":" + bucket;
    }

    public void checkAndRecordRequestAccess(String clientIp, String email) {
        long hourWindow = 3600L;
        long bucket = (clock.millis() / 1000L) / hourWindow;
        String ipKey = ipKey(Scope.REQUEST_ACCESS, clientIp, bucket);
        String emailKey = idKey(Scope.REQUEST_ACCESS, email, bucket);
        try {
            if (isLimitReached(ipKey, 10) || isLimitReached(emailKey, 5)) {
                long remaining = hourWindow - ((clock.millis() / 1000L) % hourWindow);
                throw new RateLimitExceededException(Math.max(1, remaining));
            }
            incrementKeyWithWindow(ipKey, hourWindow);
            if (emailKey != null) {
                incrementKeyWithWindow(emailKey, hourWindow);
            }
        } catch (RateLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during request-access rate-limit check: {}", e.getMessage());
        }
    }

    private void incrementKeyWithWindow(String key, long seconds) {
        Long count = redisTemplate.opsForValue().increment(key);
        if (count != null && count == 1L) {
            redisTemplate.expire(key, Duration.ofSeconds(seconds));
        }
    }

    private String idKey(Scope scope, String identifier, long bucket) {
        if (identifier == null || identifier.isBlank()) {
            return null;
        }
        return "auth:rl:" + scope.keyPart + ":id:" + identifier.trim().toLowerCase(Locale.ROOT) + ":" + bucket;
    }
}
