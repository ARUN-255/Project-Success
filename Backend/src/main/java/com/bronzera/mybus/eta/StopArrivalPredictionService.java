package com.bronzera.mybus.eta;

import com.bronzera.mybus.trip.Trip;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class StopArrivalPredictionService {

    private static final Logger log = LoggerFactory.getLogger(StopArrivalPredictionService.class);

    public static final int MAX_SAMPLES_PER_STOP = 20;
    public static final int MIN_SAMPLES_REQUIRED = 5;
    static final Duration CACHE_TTL = Duration.ofMinutes(15);
    private static final String EMPTY_SENTINEL = "EMPTY";
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private final EntityManager entityManager;
    private final StringRedisTemplate redisTemplate;

    public StopArrivalPredictionService(EntityManager entityManager, StringRedisTemplate redisTemplate) {
        this.entityManager = entityManager;
        this.redisTemplate = redisTemplate;
    }

    public record StopPrediction(LocalTime typicalArrival, int sampleCount, int typicalDelayMinutes) {}

    public Map<Long, StopPrediction> getPredictions(Long routeId, Trip.TripType tripType) {
        String cacheKey = cacheKey(routeId, tripType);
        Map<Long, StopPrediction> cached = readCache(cacheKey);
        if (cached != null) {
            return cached;
        }

        Map<Long, StopPrediction> computed = computeFromHistory(routeId, tripType);
        writeCache(cacheKey, computed);
        return computed;
    }

    static String cacheKey(Long routeId, Trip.TripType tripType) {
        return "eta:typical:" + routeId + ":" + tripType.name();
    }

    /**
     * Computes median of a non-empty list of delay values in minutes, rounded to nearest integer.
     */
    public static int medianMinutes(List<Double> values) {
        if (values == null || values.isEmpty()) {
            throw new IllegalArgumentException("Cannot compute median of empty list");
        }
        List<Double> sorted = new ArrayList<>(values);
        Collections.sort(sorted);
        int n = sorted.size();
        if (n % 2 == 1) {
            return (int) Math.round(sorted.get(n / 2));
        }
        double mid = (sorted.get(n / 2 - 1) + sorted.get(n / 2)) / 2.0;
        return (int) Math.round(mid);
    }

    private Map<Long, StopPrediction> computeFromHistory(Long routeId, Trip.TripType tripType) {
        String fallbackCol = tripType == Trip.TripType.EVENING ? "rs.evening_time" : "rs.morning_time";

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT ranked.stop_id, ranked.sched_time, ranked.delay_seconds FROM (" +
                "  SELECT sa.stop_id, " +
                "         COALESCE(sa.scheduled_time, " + fallbackCol + ") AS sched_time, " +
                "         EXTRACT(EPOCH FROM ((sa.arrived_at AT TIME ZONE 'Asia/Kolkata')::time - COALESCE(sa.scheduled_time, " + fallbackCol + "))) AS delay_seconds, " +
                "         ROW_NUMBER() OVER (PARTITION BY sa.stop_id ORDER BY sa.arrived_at DESC) AS rn " +
                "  FROM stop_arrival sa " +
                "  JOIN trip t ON t.id = sa.trip_id " +
                "  JOIN route_stop rs ON rs.route_id = t.route_id AND rs.stop_id = sa.stop_id AND rs.trip_type = t.trip_type " +
                "  WHERE t.route_id = :rid " +
                "    AND t.trip_type = :tt " +
                "    AND t.status <> 'AUTO_ENDED' " +
                "    AND (t.ended_by IS NULL OR t.ended_by <> 'AUTO') " +
                "    AND NOT EXISTS (" +
                "      SELECT 1 FROM alert a " +
                "      WHERE a.route_id = t.route_id " +
                "        AND a.alert_type = 'MISSED_START' " +
                "        AND a.trip_type = t.trip_type " +
                "        AND a.alert_date = (t.started_at AT TIME ZONE 'Asia/Kolkata')::date" +
                "    ) " +
                "    AND COALESCE(sa.scheduled_time, " + fallbackCol + ") IS NOT NULL " +
                "    AND ABS(EXTRACT(EPOCH FROM ((sa.arrived_at AT TIME ZONE 'Asia/Kolkata')::time - COALESCE(sa.scheduled_time, " + fallbackCol + ")))) <= 3600" +
                ") ranked " +
                "WHERE ranked.rn <= :maxSamples"
        )
                .setParameter("rid", routeId)
                .setParameter("tt", tripType.name())
                .setParameter("maxSamples", MAX_SAMPLES_PER_STOP)
                .getResultList();

        Map<Long, List<Double>> delaysByStop = new HashMap<>();
        Map<Long, LocalTime> latestSchedByStop = new HashMap<>();

        for (Object[] row : rows) {
            Long stopId = ((Number) row[0]).longValue();
            LocalTime sched = toLocalTime(row[1]);
            if (sched == null || row[2] == null) {
                continue;
            }
            double delayMinutes = ((Number) row[2]).doubleValue() / 60.0;
            delaysByStop.computeIfAbsent(stopId, k -> new ArrayList<>()).add(delayMinutes);
            latestSchedByStop.putIfAbsent(stopId, sched);
        }

        Map<Long, StopPrediction> result = new HashMap<>();
        for (Map.Entry<Long, List<Double>> entry : delaysByStop.entrySet()) {
            List<Double> delays = entry.getValue();
            if (delays.size() < MIN_SAMPLES_REQUIRED) {
                continue;
            }
            int medianDelay = medianMinutes(delays);
            LocalTime sched = latestSchedByStop.get(entry.getKey());
            LocalTime typical = sched.plusMinutes(medianDelay);
            result.put(entry.getKey(), new StopPrediction(typical, delays.size(), medianDelay));
        }
        return result;
    }

    private static LocalTime toLocalTime(Object value) {
        if (value == null) return null;
        if (value instanceof LocalTime lt) return lt;
        if (value instanceof java.sql.Time t) return t.toLocalTime();
        return LocalTime.parse(value.toString());
    }

    private Map<Long, StopPrediction> readCache(String key) {
        try {
            String raw = redisTemplate.opsForValue().get(key);
            if (raw == null) return null;
            if (EMPTY_SENTINEL.equals(raw)) return Map.of();
            Map<Long, StopPrediction> map = new HashMap<>();
            for (String line : raw.split("\n")) {
                if (line.isBlank()) continue;
                String[] parts = line.split("\\|");
                if (parts.length != 4) continue;
                long stopId = Long.parseLong(parts[0]);
                LocalTime typical = LocalTime.parse(parts[1], TIME_FMT);
                int count = Integer.parseInt(parts[2]);
                int delay = Integer.parseInt(parts[3]);
                map.put(stopId, new StopPrediction(typical, count, delay));
            }
            return map;
        } catch (Exception e) {
            log.debug("Redis typical arrival read failed for {}: {}", key, e.getMessage());
            return null;
        }
    }

    private void writeCache(String key, Map<Long, StopPrediction> data) {
        try {
            if (data.isEmpty()) {
                redisTemplate.opsForValue().set(key, EMPTY_SENTINEL, CACHE_TTL);
                return;
            }
            StringBuilder sb = new StringBuilder();
            for (Map.Entry<Long, StopPrediction> e : data.entrySet()) {
                StopPrediction p = e.getValue();
                sb.append(e.getKey()).append('|')
                        .append(p.typicalArrival().format(TIME_FMT)).append('|')
                        .append(p.sampleCount()).append('|')
                        .append(p.typicalDelayMinutes()).append('\n');
            }
            redisTemplate.opsForValue().set(key, sb.toString(), CACHE_TTL);
        } catch (Exception e) {
            log.debug("Redis typical arrival write failed for {}: {}", key, e.getMessage());
        }
    }
}
