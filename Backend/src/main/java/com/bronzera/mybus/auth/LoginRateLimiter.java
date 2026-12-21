package com.bronzera.mybus.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.Collections;
import java.util.Locale;

@Component
public class LoginRateLimiter {

    public record Reservation(Scope scope, String clientIp, String identifier, long bucket) {}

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

    // Atomic INCR + conditional EXPIRE in a single Redis round trip.
    private static final DefaultRedisScript<Long> ATOMIC_INCR_WITH_EXPIRE = new DefaultRedisScript<>(
            "local c = redis.call('INCR', KEYS[1]) "
                    + "if c == 1 then redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1])) end "
                    + "return c",
            Long.class
    );

    // Atomic clamped DECR so releasing a successful login never drives the counter below 0.
    private static final DefaultRedisScript<Long> ATOMIC_DECR_FLOOR_ZERO = new DefaultRedisScript<>(
            "local c = tonumber(redis.call('GET', KEYS[1]) or '0') "
                    + "if c > 0 then return redis.call('DECR', KEYS[1]) end "
                    + "return 0",
            Long.class
    );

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
                throw new RateLimitExceededException(remainingSeconds(windowSeconds));
            }
        } catch (RateLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during rate-limit check (failing closed): {}", e.getMessage());
            throw failClosed();
        }
    }

    public void recordAttempt(Scope scope, String clientIp, String identifier) {
        long bucket = currentBucket();
        try {
            atomicIncrement(ipKey(scope, clientIp, bucket), windowSeconds);
            String idKey = idKey(scope, identifier, bucket);
            if (idKey != null) {
                atomicIncrement(idKey, windowSeconds);
            }
        } catch (Exception e) {
            log.warn("Redis unavailable during rate-limit update (failing closed): {}", e.getMessage());
            throw failClosed();
        }
    }

    /**
     * Atomically increments IP and identifier counters and rejects if either exceeds its limit.
     */
    public Reservation checkAndRecord(Scope scope, String clientIp, String identifier) {
        long bucket = currentBucket();
        int ipLimit = scope == Scope.OTP ? maxIpOtpAttempts : maxIpLoginAttempts;
        try {
            Long ipCount = atomicIncrement(ipKey(scope, clientIp, bucket), windowSeconds);
            String idKey = idKey(scope, identifier, bucket);
            Long idCount = (idKey != null) ? atomicIncrement(idKey, windowSeconds) : null;
            if ((ipCount != null && ipCount > ipLimit)
                    || (idCount != null && idCount > maxIdentifierAttempts)) {
                throw new RateLimitExceededException(remainingSeconds(windowSeconds));
            }
            return new Reservation(scope, clientIp, identifier, bucket);
        } catch (RateLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during atomic rate-limit check (failing closed): {}", e.getMessage());
            throw failClosed();
        }
    }

    public void checkAndRecordRequestAccess(String clientIp, String email) {
        long hourWindow = 3600L;
        long bucket = (clock.millis() / 1000L) / hourWindow;
        String ipKey = ipKey(Scope.REQUEST_ACCESS, clientIp, bucket);
        String emailKey = idKey(Scope.REQUEST_ACCESS, email, bucket);
        try {
            Long ipCount = atomicIncrement(ipKey, hourWindow);
            Long emailCount = (emailKey != null) ? atomicIncrement(emailKey, hourWindow) : null;
            if ((ipCount != null && ipCount > 10L)
                    || (emailCount != null && emailCount > 5L)) {
                throw new RateLimitExceededException(remainingSeconds(hourWindow));
            }
        } catch (RateLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during request-access rate-limit check (failing closed): {}", e.getMessage());
            throw failClosed();
        }
    }

    /**
     * Releases a previously reserved attempt slot on success so valid logins do not consume failure quota.
     */
    public void releaseAttempt(Reservation reservation) {
        if (reservation == null) {
            return;
        }
        long bucket = reservation.bucket();
        try {
            atomicDecrement(ipKey(reservation.scope(), reservation.clientIp(), bucket));
            String idKey = idKey(reservation.scope(), reservation.identifier(), bucket);
            if (idKey != null) {
                atomicDecrement(idKey);
            }
        } catch (Exception e) {
            log.warn("Redis unavailable during rate-limit release (ignoring after success): {}", e.getMessage());
        }
    }

    private void atomicDecrement(String key) {
        if (key == null) {
            return;
        }
        redisTemplate.execute(ATOMIC_DECR_FLOOR_ZERO, Collections.singletonList(key));
    }

    private long currentBucket() {
        return (clock.millis() / 1000L) / windowSeconds;
    }

    private long remainingSeconds(long window) {
        return Math.max(1, window - ((clock.millis() / 1000L) % window));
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

    private Long atomicIncrement(String key, long seconds) {
        return redisTemplate.execute(
                ATOMIC_INCR_WITH_EXPIRE,
                Collections.singletonList(key),
                String.valueOf(seconds)
        );
    }

    private ResponseStatusException failClosed() {
        return new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Service temporarily unavailable. Try again shortly"
        );
    }

    private String ipKey(Scope scope, String clientIp, long bucket) {
        String cleanIp = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        return "auth:rl:" + scope.keyPart + ":ip:" + cleanIp + ":" + bucket;
    }

    private String idKey(Scope scope, String identifier, long bucket) {
        if (identifier == null || identifier.isBlank()) {
            return null;
        }
        return "auth:rl:" + scope.keyPart + ":id:" + identifier.trim().toLowerCase(Locale.ROOT) + ":" + bucket;
    }
}
