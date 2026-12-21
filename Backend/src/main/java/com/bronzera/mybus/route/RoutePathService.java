package com.bronzera.mybus.route;


import com.bronzera.mybus.config.RedisRateLimits;
import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.trip.Trip;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.persistence.EntityManager;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class RoutePathService {

    private static final Logger log = LoggerFactory.getLogger(RoutePathService.class);
    private static final Duration PATH_CACHE_TTL = Duration.ofHours(1);
    private static final int MAX_GENERATE_PER_HOUR = 10;

    private final RouteRepository routeRepository;
    private final RoutePathRepository routePathRepository;
    private final RouteService routeService;
    private final RoutingClient routingClient;
    private final EntityManager entityManager;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;

    public RoutePathService(
        RouteRepository routeRepository,
        RoutePathRepository routePathRepository,
        RouteService routeService,
        RoutingClient routingClient,
        EntityManager entityManager,
        StringRedisTemplate redisTemplate,
        ObjectMapper objectMapper,
        TransactionTemplate transactionTemplate
    ) {
        this.routeRepository = routeRepository;
        this.routePathRepository = routePathRepository;
        this.routeService = routeService;
        this.routingClient = routingClient;
        this.entityManager = entityManager;
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
        this.transactionTemplate = transactionTemplate;
    }

    public RoutePathResponse generate(Long routeId, Trip.TripType tripType) {
        Trip.TripType effectiveTrip = tripType != null ? tripType : Trip.TripType.MORNING;

        routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));

        List<RouteStop> stops = loadOrderedStops(routeId, effectiveTrip);
        if (stops.size() < 2) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "At least 2 stops are required to generate a " + effectiveTrip + " path"
            );
        }

        List<PolylineUtil.LatLng> waypoints = stops.stream()
                .map(rs -> new PolylineUtil.LatLng(rs.getStop().getLatitude(), rs.getStop().getLongitude()))
                .toList();

        List<PolylineUtil.LatLng> mergedPath;
        try {
            mergedPath = fetchAndMerge(waypoints);
        } catch (RoutingClient.RoutingException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, e.getMessage());
        }

        String encoded = PolylineUtil.encode(mergedPath);
        int lengthM = PolylineUtil.totalLengthMeters(mergedPath);
        OffsetDateTime now = OffsetDateTime.now();

        List<Integer> stopDistances = PolylineUtil.projectStopsMonotonically(mergedPath, waypoints);

        RoutePathResponse response = transactionTemplate.execute(status -> {
            Route managedRoute = routeRepository.findById(routeId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
            List<RouteStop> managedStops = loadOrderedStops(routeId, effectiveTrip);

            RoutePath routePath = routePathRepository.findByRouteIdAndTripType(routeId, effectiveTrip)
                    .orElseGet(() -> {
                        RoutePath rp = new RoutePath();
                        rp.setRoute(managedRoute);
                        rp.setTripType(effectiveTrip);
                        return rp;
                    });
            routePath.setPathPolyline(encoded);
            routePath.setPathLengthM(lengthM);
            routePath.setPathGeneratedAt(now);
            routePathRepository.save(routePath);

            List<StopPathDistance> stopDtos = new ArrayList<>(managedStops.size());
            for (int i = 0; i < managedStops.size(); i++) {
                RouteStop rs = managedStops.get(i);
                int d = i < stopDistances.size() ? stopDistances.get(i) : 0;
                rs.setDistanceAlongPathM(d);
                entityManager.merge(rs);
                stopDtos.add(new StopPathDistance(rs.getStop().getId(), d));
            }
            return new RoutePathResponse(routeId, effectiveTrip, encoded, lengthM, stopDtos);
        });

        evictPathCache(routeId, effectiveTrip);
        routeService.evictRouteStopsCache(routeId);
        return response;
    }

    public List<RoutePathResponse> generateForAdmin(Long routeId, String tripParam, AuthUser user) {
        routeService.assertRouteCollege(routeId, user);
        enforceRateLimit(user.id());

        String normalized = (tripParam == null || tripParam.isBlank()) ? "BOTH" : tripParam.trim().toUpperCase();
        if ("BOTH".equals(normalized)) {
            List<RoutePathResponse> results = new ArrayList<>(2);
            results.add(generate(routeId, Trip.TripType.MORNING));
            results.add(generate(routeId, Trip.TripType.EVENING));
            return results;
        }
        try {
            Trip.TripType tripType = Trip.TripType.valueOf(normalized);
            return List.of(generate(routeId, tripType));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "trip must be MORNING, EVENING, or BOTH");
        }
    }

    @Transactional(readOnly = true)
    public RoutePathResponse getPath(Long routeId, Trip.TripType tripType, AuthUser user) {
        routeService.assertRouteCollege(routeId, user);
        Trip.TripType effectiveTrip = tripType != null ? tripType : Trip.TripType.MORNING;

        String cacheKey = pathCacheKey(routeId, effectiveTrip);
        try {
            String cached = redisTemplate.opsForValue().get(cacheKey);
            if (cached != null && !cached.isBlank()) {
                return objectMapper.readValue(cached, RoutePathResponse.class);
            }
        } catch (Exception e) {
            log.debug("Redis read failed for {}: {}", cacheKey, e.getMessage());
        }

        RoutePath routePath = routePathRepository.findByRouteIdAndTripType(routeId, effectiveTrip)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route path has not been generated yet"));
        if (routePath.getPathPolyline() == null || routePath.getPathPolyline().isBlank()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Route path has not been generated yet");
        }

        List<RouteStop> stops = loadOrderedStops(routeId, effectiveTrip);
        List<StopPathDistance> stopDtos = stops.stream()
                .map(rs -> new StopPathDistance(rs.getStop().getId(), rs.getDistanceAlongPathM()))
                .toList();

        int lengthM = routePath.getPathLengthM() != null ? routePath.getPathLengthM() : 0;
        RoutePathResponse response = new RoutePathResponse(
            routeId, effectiveTrip, routePath.getPathPolyline(), lengthM, stopDtos
        );

        try {
            redisTemplate.opsForValue().set(cacheKey, objectMapper.writeValueAsString(response), PATH_CACHE_TTL);
        } catch (Exception e) {
            log.debug("Redis write failed for {}: {}", cacheKey, e.getMessage());
        }

        return response;
    }

    List<PolylineUtil.LatLng> fetchAndMerge(List<PolylineUtil.LatLng> waypoints) {
        int max = Math.max(2, routingClient.maxWaypoints());
        if (waypoints.size() <= max) {
            return routingClient.getDrivingPath(waypoints);
        }

        List<PolylineUtil.LatLng> merged = new ArrayList<>();
        int start = 0;
        while (start < waypoints.size() - 1) {
            int end = Math.min(start + max, waypoints.size());
            List<PolylineUtil.LatLng> chunk = waypoints.subList(start, end);
            List<PolylineUtil.LatLng> chunkPath = routingClient.getDrivingPath(chunk);

            for (int i = 0; i < chunkPath.size(); i++) {
                PolylineUtil.LatLng pt = chunkPath.get(i);
                if (!merged.isEmpty() && i == 0) {
                    PolylineUtil.LatLng last = merged.get(merged.size() - 1);
                    if (Math.abs(last.lat() - pt.lat()) < 1e-5 && Math.abs(last.lon() - pt.lon()) < 1e-5) {
                        continue;
                    }
                }
                merged.add(pt);
            }

            if (end >= waypoints.size()) {
                break;
            }
            start = end - 1;
        }
        return merged;
    }

    public void evictPathCache(Long routeId, Trip.TripType tripType) {
        try {
            redisTemplate.delete(pathCacheKey(routeId, tripType));
        } catch (Exception e) {
            log.debug("Redis evict failed for route path {} {}: {}", routeId, tripType, e.getMessage());
        }
    }

    private void enforceRateLimit(Long userId) {
        String key = "path:gen:rate:" + userId;
        try {
            Long count = RedisRateLimits.incrementWithExpiry(redisTemplate, key, Duration.ofHours(1));
            if (count != null && count > MAX_GENERATE_PER_HOUR) {
                throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Too many path generation requests. Please try again later."
                );
            }
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during path generation rate-limit check (failing closed): {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service temporarily unavailable. Try again shortly");
        }
    }

    private List<RouteStop> loadOrderedStops(Long routeId, Trip.TripType tripType) {
        return entityManager.createQuery(
                "SELECT rs FROM RouteStop rs JOIN FETCH rs.stop WHERE rs.route.id = :routeId AND rs.tripType = :tripType ORDER BY rs.sequenceOrder ASC",
                RouteStop.class)
                .setParameter("routeId", routeId)
                .setParameter("tripType", tripType)
                .getResultList();
    }

    private static String pathCacheKey(Long routeId, Trip.TripType tripType) {
        return "route:" + routeId + ":path:" + tripType.name();
    }

    public record StopPathDistance(Long stopId, Integer distanceAlongM) {}

    public record RoutePathResponse(
        Long routeId,
        Trip.TripType tripType,
        String polyline,
        int lengthM,
        List<StopPathDistance> stops
    ) {}
}