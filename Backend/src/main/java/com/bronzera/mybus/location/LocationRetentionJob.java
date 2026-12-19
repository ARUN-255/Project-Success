package com.bronzera.mybus.location;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

/**
 * Nightly retention job deleting old location_ping rows in small batches while
 * never deleting pings belonging to a currently RUNNING trip.
 * Uses a Redis lock so only one instance runs it per schedule window.
 */
@Component
public class LocationRetentionJob {

    private static final Logger log = LoggerFactory.getLogger(LocationRetentionJob.class);

    static final String LOCK_KEY = "lock:retention:location";
    private static final Duration LOCK_TTL = Duration.ofMinutes(30);
    private static final int BATCH_SIZE = 10_000;
    private static final long PAUSE_BETWEEN_BATCHES_MS = 50L;

    private static final String DELETE_BATCH_SQL =
            "DELETE FROM location_ping " +
            "WHERE id IN (" +
            "  SELECT lp.id FROM location_ping lp " +
            "  JOIN trip t ON t.id = lp.trip_id " +
            "  WHERE lp.recorded_at < ? " +
            "    AND t.status <> 'RUNNING' " +
            "  ORDER BY lp.id " +
            "  LIMIT ?" +
            ")";

    private final JdbcTemplate jdbcTemplate;
    private final StringRedisTemplate redisTemplate;
    private final Clock clock;
    private final Counter deletedCounter;
    private final int retentionDays;
    private final int stopArrivalRetentionDays;

    public LocationRetentionJob(
            JdbcTemplate jdbcTemplate,
            StringRedisTemplate redisTemplate,
            Clock clock,
            MeterRegistry meterRegistry,
            @Value("${app.retention.location-days:30}") int retentionDays,
            @Value("${app.retention.stop-arrival-days:120}") int stopArrivalRetentionDays
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.redisTemplate = redisTemplate;
        this.clock = clock;
        this.deletedCounter = meterRegistry.counter("mybus.retention.deleted");
        this.retentionDays = Math.max(1, retentionDays);
        this.stopArrivalRetentionDays = Math.max(1, stopArrivalRetentionDays);
    }

    @Scheduled(cron = "0 30 3 * * *", zone = "Asia/Kolkata")
    public void runNightly() {
        if (!acquireLock()) {
            log.debug("Skipping location retention job; Redis lock {} is held", LOCK_KEY);
            return;
        }
        try {
            deleteOldPings();
            deleteOldStopArrivals();
        } finally {
            releaseLock();
        }
    }

    /**
     * Deletes location_ping rows older than {@code retentionDays} for non-RUNNING trips
     * in batches of {@value #BATCH_SIZE}. Returns total deleted row count.
     */
    public long deleteOldPings() {
        Instant cutoff = clock.instant().minus(retentionDays, ChronoUnit.DAYS);
        Timestamp cutoffTs = Timestamp.from(cutoff);
        long totalDeleted = 0;

        while (true) {
            int deleted = jdbcTemplate.update(DELETE_BATCH_SQL, cutoffTs, BATCH_SIZE);
            totalDeleted += deleted;
            if (deleted < BATCH_SIZE) {
                break;
            }
            sleepQuietly(PAUSE_BETWEEN_BATCHES_MS);
        }

        if (totalDeleted > 0) {
            deletedCounter.increment(totalDeleted);
        }
        log.info("Location retention completed: deleted {} ping row(s) older than {} days (cutoff={})",
                totalDeleted, retentionDays, cutoff);
        return totalDeleted;
    }

    public long deleteOldStopArrivals() {
        Instant cutoff = clock.instant().minus(stopArrivalRetentionDays, ChronoUnit.DAYS);
        Timestamp cutoffTs = Timestamp.from(cutoff);
        int deleted = jdbcTemplate.update(
                "DELETE FROM stop_arrival WHERE arrived_at < ?",
                cutoffTs
        );
        log.info("Stop arrival retention completed: deleted {} row(s) older than {} days (cutoff={})",
                deleted, stopArrivalRetentionDays, cutoff);
        return deleted;
    }

    private boolean acquireLock() {
        try {
            Boolean acquired = redisTemplate.opsForValue().setIfAbsent(LOCK_KEY, "1", LOCK_TTL);
            return Boolean.TRUE.equals(acquired);
        } catch (Exception e) {
            log.warn("Could not acquire Redis lock {} for location retention; skipping run: {}",
                    LOCK_KEY, e.getMessage());
            return false;
        }
    }

    private void releaseLock() {
        try {
            redisTemplate.delete(LOCK_KEY);
        } catch (Exception e) {
            log.debug("Could not release Redis lock {}: {}", LOCK_KEY, e.getMessage());
        }
    }

    private static void sleepQuietly(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
