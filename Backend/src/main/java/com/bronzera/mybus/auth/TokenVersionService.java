package com.bronzera.mybus.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;

/**
 * Caches per-user JWT token_version in Redis (TTL 60s) with DB fallback.
 * Fails safe to DB when Redis is unavailable so users are never locked out.
 */
@Service
public class TokenVersionService {

    private static final Logger log = LoggerFactory.getLogger(TokenVersionService.class);
    private static final Duration CACHE_TTL = Duration.ofSeconds(60);

    private final StringRedisTemplate redisTemplate;
    private final JdbcTemplate jdbcTemplate;

    public TokenVersionService(StringRedisTemplate redisTemplate, JdbcTemplate jdbcTemplate) {
        this.redisTemplate = redisTemplate;
        this.jdbcTemplate = jdbcTemplate;
    }

    public int getCurrentVersion(String role, Long userId) {
        String key = cacheKey(role, userId);
        try {
            String cached = redisTemplate.opsForValue().get(key);
            if (cached != null) {
                return Integer.parseInt(cached);
            }
        } catch (Exception e) {
            log.debug("Redis read failed for {}: {}; falling back to DB", key, e.getMessage());
        }

        int dbVersion = fetchVersionFromDb(role, userId);
        putInCache(key, dbVersion);
        return dbVersion;
    }

    public void updateCache(String role, Long userId, int newVersion) {
        putInCache(cacheKey(role, userId), newVersion);
    }

    public void evict(String role, Long userId) {
        try {
            redisTemplate.delete(cacheKey(role, userId));
        } catch (Exception e) {
            log.debug("Redis delete failed for token version key: {}", e.getMessage());
        }
    }

    private int fetchVersionFromDb(String role, Long userId) {
        String table = tableForRole(role);
        Integer version = jdbcTemplate.queryForObject(
                "SELECT token_version FROM " + table + " WHERE id = ?",
                Integer.class,
                userId
        );
        return version != null ? version : 0;
    }

    private void putInCache(String key, int version) {
        try {
            redisTemplate.opsForValue().set(key, String.valueOf(version), CACHE_TTL);
        } catch (Exception e) {
            log.debug("Redis write failed for {}: {}", key, e.getMessage());
        }
    }

    static String cacheKey(String role, Long userId) {
        return "tokver:" + tableForRole(role) + ":" + userId;
    }

    private static String tableForRole(String role) {
        if ("STUDENT".equals(role)) return "student";
        if ("DRIVER".equals(role)) return "driver";
        return "admin";
    }
}
