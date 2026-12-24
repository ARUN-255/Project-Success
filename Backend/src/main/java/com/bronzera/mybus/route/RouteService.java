package com.bronzera.mybus.route;

import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.bus.Bus;
import com.bronzera.mybus.bus.BusRepository;
import com.bronzera.mybus.college.College;
import com.bronzera.mybus.college.CollegeRepository;
import com.bronzera.mybus.trip.Trip;

import jakarta.persistence.EntityManager;
import jakarta.validation.constraints.NotNull;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class RouteService {

    private static final Logger log = LoggerFactory.getLogger(RouteService.class);

    private final RouteRepository routeRepository;
    private final BusRepository busRepository;
    private final CollegeRepository collegeRepository;
    private final EntityManager entityManager;
    private final StringRedisTemplate redisTemplate;

    public RouteService(
        RouteRepository routeRepository,
        BusRepository busRepository,
        CollegeRepository collegeRepository,
        EntityManager entityManager,
        StringRedisTemplate redisTemplate
    ) {
        this.routeRepository = routeRepository;
        this.busRepository = busRepository;
        this.collegeRepository = collegeRepository;
        this.entityManager = entityManager;
        this.redisTemplate = redisTemplate;
    }

    @Transactional(readOnly = true)
    public List<Route> listRoutesByCollege(Long collegeId) {
        return routeRepository.findByBusCollegeIdAndActiveTrue(collegeId);
    }

    @Transactional(readOnly = true)
    public List<Route> listAllRoutesByCollege(Long collegeId) {
        return routeRepository.findByBusCollegeId(collegeId);
    }

    @Transactional
    public Stop createStop(Long collegeId, String name, Double latitude, Double longitude) {
        if (name == null || name.isBlank() || latitude == null || longitude == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stop name, latitude, and longitude are required");
        }

        College college = collegeRepository.findById(collegeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "College not found"));

        Stop stop = new Stop();
        stop.setCollege(college);
        stop.setName(name.trim());
        stop.setLatitude(latitude);
        stop.setLongitude(longitude);
        entityManager.persist(stop);
        return stop;
    }

    public List<Stop> listStopsByCollege(Long collegeId) {
        return entityManager.createQuery(
                "SELECT s FROM Stop s WHERE s.college.id = :collegeId ORDER BY s.name", Stop.class)
                .setParameter("collegeId", collegeId)
                .getResultList();
    }

    @Transactional
    public Route createRoute(Long busId, String name, List<StopTimeInput> stops, AuthUser user) {
        if (name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Route name is required");
        }
        if (stops == null || stops.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one stop is required");
        }

        Bus bus = busRepository.findById(busId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Bus not found"));
        user.assertCollegeAccess(bus.getCollege().getId());

        Set<Long> seenStopIds = new HashSet<>();
        LocalTime prevMorning = null;
        LocalTime prevEvening = null;
        List<Stop> resolvedStops = new ArrayList<>();

        for (StopTimeInput item : stops) {
            if (item == null || item.stopId() == null || item.morningTime() == null || item.eveningTime() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Each stop needs stopId, morningTime, and eveningTime");
            }
            if (!seenStopIds.add(item.stopId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Duplicate stop on route: " + item.stopId());
            }
            if (prevMorning != null && !item.morningTime().isAfter(prevMorning)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Morning stop times must be strictly increasing");
            }
            if (prevEvening != null && !item.eveningTime().isBefore(prevEvening)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Evening stop times must increase in reverse stop order");
            }
            prevMorning = item.morningTime();
            prevEvening = item.eveningTime();

            Stop stop = entityManager.find(Stop.class, item.stopId());
            if (stop == null) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Stop not found: " + item.stopId());
            }
            if (!stop.getCollege().getId().equals(bus.getCollege().getId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stop does not belong to the bus's college");
            }
            resolvedStops.add(stop);
        }

        Route route = new Route();
        route.setBus(bus);
        route.setName(name.trim());
        route = routeRepository.save(route);

        for (int i = 0; i < stops.size(); i++) {
            StopTimeInput item = stops.get(i);
            RouteStop morningRs = new RouteStop();
            morningRs.setRoute(route);
            morningRs.setStop(resolvedStops.get(i));
            morningRs.setTripType(Trip.TripType.MORNING);
            morningRs.setSequenceOrder(i + 1);
            morningRs.setMorningTime(item.morningTime());
            morningRs.setEveningTime(item.eveningTime());
            entityManager.persist(morningRs);
        }

        for (int i = stops.size() - 1, seq = 1; i >= 0; i--, seq++) {
            StopTimeInput item = stops.get(i);
            RouteStop eveningRs = new RouteStop();
            eveningRs.setRoute(route);
            eveningRs.setStop(resolvedStops.get(i));
            eveningRs.setTripType(Trip.TripType.EVENING);
            eveningRs.setSequenceOrder(seq);
            eveningRs.setMorningTime(item.morningTime());
            eveningRs.setEveningTime(item.eveningTime());
            entityManager.persist(eveningRs);
        }

        evictRouteStopsCache(route.getId());
        return route;
    }

    @Transactional
    public ReplaceStopsResult replaceTripStops(
        Long routeId,
        Trip.TripType tripType,
        List<TripStopInput> stops,
        AuthUser user
    ) {
        if (tripType == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "tripType is required (MORNING or EVENING)");
        }
        if (stops == null || stops.size() < 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least 2 stops are required");
        }

        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        Long collegeId = route.getBus().getCollege().getId();
        user.assertCollegeAccess(collegeId);

        long runningTrips = ((Number) entityManager.createNativeQuery(
                        "SELECT COUNT(*) FROM trip WHERE route_id = :routeId AND status = 'RUNNING'")
                .setParameter("routeId", routeId)
                .getSingleResult()).longValue();
        if (runningTrips > 0) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Cannot edit stops while this route has a running trip"
            );
        }

        Set<Long> seenStopIds = new HashSet<>();
        LocalTime prevTime = null;
        List<Stop> resolvedStops = new ArrayList<>(stops.size());
        List<Long> newStopIds = new ArrayList<>(stops.size());

        for (TripStopInput item : stops) {
            if (item == null || item.stopId() == null || item.time() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Each stop needs stopId and time");
            }
            if (!seenStopIds.add(item.stopId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Duplicate stop on route: " + item.stopId());
            }
            if (prevTime != null && !item.time().isAfter(prevTime)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stop times must be strictly increasing");
            }
            prevTime = item.time();

            Stop stop = entityManager.find(Stop.class, item.stopId());
            if (stop == null) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Stop not found: " + item.stopId());
            }
            if (!stop.getCollege().getId().equals(collegeId)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stop does not belong to the route's college");
            }
            resolvedStops.add(stop);
            newStopIds.add(stop.getId());
        }

        entityManager.createQuery(
                        "DELETE FROM RouteStop rs WHERE rs.route.id = :routeId AND rs.tripType = :tripType")
                .setParameter("routeId", routeId)
                .setParameter("tripType", tripType)
                .executeUpdate();
        entityManager.flush();

        List<RouteStop> savedStops = new ArrayList<>(stops.size());
        for (int i = 0; i < stops.size(); i++) {
            TripStopInput item = stops.get(i);
            RouteStop rs = new RouteStop();
            rs.setRoute(route);
            rs.setStop(resolvedStops.get(i));
            rs.setTripType(tripType);
            rs.setSequenceOrder(i + 1);
            // Keep both NOT NULL columns valid and consistent with the trip's scheduled time.
            rs.setMorningTime(item.time());
            rs.setEveningTime(item.time());
            rs.setDistanceAlongPathM(null);
            entityManager.persist(rs);
            savedStops.add(rs);
        }

        entityManager.createNativeQuery(
                        "DELETE FROM route_path WHERE route_id = :routeId AND trip_type = :tripType")
                .setParameter("routeId", routeId)
                .setParameter("tripType", tripType.name())
                .executeUpdate();

        int affectedStudents = entityManager.createNativeQuery(
                        "DELETE FROM student_route_pref WHERE route_id = :routeId AND trip_type = :tripType AND stop_id NOT IN (:stopIds)")
                .setParameter("routeId", routeId)
                .setParameter("tripType", tripType.name())
                .setParameter("stopIds", newStopIds)
                .executeUpdate();

        evictRouteStopsCache(routeId);
        evictRoutePathCache(routeId, tripType);
        return new ReplaceStopsResult(routeId, tripType, savedStops, affectedStudents);
    }

    @Transactional
    public Route updateRoute(Long routeId, String name, Boolean active, AuthUser user) {
        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        user.assertCollegeAccess(route.getBus().getCollege().getId());

        if (name != null) {
            if (name.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Route name must not be blank");
            }
            if (name.trim().length() > 200) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Route name must be 200 characters or fewer");
            }
            route.setName(name.trim());
        }
        if (active != null) {
            route.setActive(active);
        }

        Route saved = routeRepository.save(route);
        evictRouteStopsCache(routeId);
        return saved;
    }

    @Transactional
    public Stop updateStop(Long stopId, String name, Double latitude, Double longitude, AuthUser user) {
        Stop stop = entityManager.find(Stop.class, stopId);
        if (stop == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Stop not found");
        }
        user.assertCollegeAccess(stop.getCollege().getId());

        if (name != null) {
            if (name.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stop name must not be blank");
            }
            if (name.trim().length() > 200) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stop name must be 200 characters or fewer");
            }
            stop.setName(name.trim());
        }

        boolean positionChanged = false;
        if (latitude != null) {
            if (latitude < -90.0 || latitude > 90.0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Latitude must be between -90 and 90");
            }
            if (Double.compare(stop.getLatitude(), latitude) != 0) {
                stop.setLatitude(latitude);
                positionChanged = true;
            }
        }
        if (longitude != null) {
            if (longitude < -180.0 || longitude > 180.0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Longitude must be between -180 and 180");
            }
            if (Double.compare(stop.getLongitude(), longitude) != 0) {
                stop.setLongitude(longitude);
                positionChanged = true;
            }
        }

        entityManager.merge(stop);

        List<Long> affectedRouteIds = entityManager.createQuery(
                        "SELECT DISTINCT rs.route.id FROM RouteStop rs WHERE rs.stop.id = :stopId", Long.class)
                .setParameter("stopId", stopId)
                .getResultList();

        if (!affectedRouteIds.isEmpty()) {
            if (positionChanged) {
                entityManager.createNativeQuery(
                                "DELETE FROM route_path WHERE route_id IN (:routeIds)")
                        .setParameter("routeIds", affectedRouteIds)
                        .executeUpdate();
                entityManager.createNativeQuery(
                                "UPDATE route_stop SET distance_along_path_m = NULL WHERE route_id IN (:routeIds)")
                        .setParameter("routeIds", affectedRouteIds)
                        .executeUpdate();
            }
            for (Long routeId : affectedRouteIds) {
                evictRouteStopsCache(routeId);
                if (positionChanged) {
                    evictRoutePathCache(routeId, Trip.TripType.MORNING);
                    evictRoutePathCache(routeId, Trip.TripType.EVENING);
                }
            }
        }

        return stop;
    }

    @Transactional
    public void deleteStop(Long stopId, AuthUser user) {
        Stop stop = entityManager.find(Stop.class, stopId);
        if (stop == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Stop not found");
        }
        user.assertCollegeAccess(stop.getCollege().getId());

        List<String> routeNames = entityManager.createQuery(
                        "SELECT DISTINCT r.name FROM RouteStop rs JOIN rs.route r WHERE rs.stop.id = :stopId ORDER BY r.name",
                        String.class)
                .setParameter("stopId", stopId)
                .getResultList();
        if (!routeNames.isEmpty()) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Stop is used by routes: " + String.join(", ", routeNames)
            );
        }

        entityManager.remove(stop);
    }

    @Transactional(readOnly = true)
    public List<RouteStop> getRouteStops(Long routeId, boolean eveningOrder, AuthUser user) {
        return getRouteStops(routeId, eveningOrder ? Trip.TripType.EVENING : Trip.TripType.MORNING, user);
    }

    @Transactional(readOnly = true)
    public List<RouteStop> getRouteStops(Long routeId, Trip.TripType tripType, AuthUser user) {
        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        user.assertCollegeAccess(route.getBus().getCollege().getId());
        return getRouteStops(routeId, tripType);
    }

    @Transactional(readOnly = true)
    public void assertRouteCollege(Long routeId, AuthUser user) {
        if (user.isOwner()) {
            return;
        }
        String key = "route:" + routeId + ":college";
        try {
            String cached = redisTemplate.opsForValue().get(key);
            if (cached != null) {
                user.assertCollegeAccess(Long.parseLong(cached));
                return;
            }
        } catch (Exception e) {
            log.debug("Redis read failed for {}: {}", key, e.getMessage());
        }

        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        Long collegeId = route.getBus().getCollege().getId();
        try {
            redisTemplate.opsForValue().set(key, String.valueOf(collegeId), Duration.ofMinutes(30));
        } catch (Exception e) {
            log.debug("Redis write failed for {}: {}", key, e.getMessage());
        }
        user.assertCollegeAccess(collegeId);
    }

    public List<RouteStop> getRouteStops(Long routeId, boolean eveningOrder) {
        return getRouteStops(routeId, eveningOrder ? Trip.TripType.EVENING : Trip.TripType.MORNING);
    }

    public List<RouteStop> getRouteStops(Long routeId, Trip.TripType tripType) {
        Trip.TripType effective = tripType != null ? tripType : Trip.TripType.MORNING;
        String key = "route:" + routeId + ":stops:" + effective.name();

        try {
            String cached = redisTemplate.opsForValue().get(key);
            if (cached != null) {
                return deserializeStops(cached, effective);
            }
        } catch (Exception e) {
            log.debug("Redis read failed for {}: {}", key, e.getMessage());
        }

        List<RouteStop> stops = entityManager.createQuery(
                "SELECT rs FROM RouteStop rs JOIN FETCH rs.stop WHERE rs.route.id = :routeId AND rs.tripType = :tripType ORDER BY rs.sequenceOrder ASC",
                RouteStop.class)
                .setParameter("routeId", routeId)
                .setParameter("tripType", effective)
                .getResultList();

        try {
            redisTemplate.opsForValue().set(key, serializeStops(stops), Duration.ofMinutes(30));
        } catch (Exception e) {
            log.debug("Redis write failed for {}: {}", key, e.getMessage());
        }
        return stops;
    }

    public void evictRouteStopsCache(Long routeId) {
        try {
            redisTemplate.delete(List.of(
                "route:" + routeId + ":stops:MORNING",
                "route:" + routeId + ":stops:EVENING",
                "route:" + routeId + ":stops:asc",
                "route:" + routeId + ":stops:desc"
            ));
        } catch (Exception e) {
            log.debug("Redis evict failed for route {}: {}", routeId, e.getMessage());
        }
    }

    public void evictRoutePathCache(Long routeId, Trip.TripType tripType) {
        try {
            redisTemplate.delete("route:" + routeId + ":path:" + tripType.name());
        } catch (Exception e) {
            log.debug("Redis path evict failed for route {} {}: {}", routeId, tripType, e.getMessage());
        }
    }

    private String serializeStops(List<RouteStop> stops) {
        StringBuilder sb = new StringBuilder();
        for (RouteStop rs : stops) {
            Stop s = rs.getStop();
            String encodedName = Base64.getEncoder().encodeToString(s.getName().getBytes(StandardCharsets.UTF_8));
            sb.append(s.getId()).append('|')
              .append(encodedName).append('|')
              .append(s.getLatitude()).append('|')
              .append(s.getLongitude()).append('|')
              .append(rs.getSequenceOrder()).append('|')
              .append(rs.getMorningTime() != null ? rs.getMorningTime().toString() : "").append('|')
              .append(rs.getEveningTime() != null ? rs.getEveningTime().toString() : "").append('\n');
        }
        return sb.toString();
    }

    private List<RouteStop> deserializeStops(String data, Trip.TripType tripType) {
        List<RouteStop> result = new ArrayList<>();
        if (data.isBlank()) return result;
        for (String line : data.split("\n")) {
            if (line.isBlank()) continue;
            String[] p = line.split("\\|", -1);
            Stop s = new Stop();
            s.setId(Long.parseLong(p[0]));
            s.setName(new String(Base64.getDecoder().decode(p[1]), StandardCharsets.UTF_8));
            s.setLatitude(Double.parseDouble(p[2]));
            s.setLongitude(Double.parseDouble(p[3]));

            RouteStop rs = new RouteStop();
            rs.setStop(s);
            rs.setTripType(tripType);
            rs.setSequenceOrder(Integer.parseInt(p[4]));
            rs.setMorningTime(p[5].isEmpty() ? null : LocalTime.parse(p[5]));
            rs.setEveningTime(p[6].isEmpty() ? null : LocalTime.parse(p[6]));
            result.add(rs);
        }
        return result;
    }

    public record StopTimeInput(
        @NotNull Long stopId,
        @NotNull LocalTime morningTime,
        @NotNull LocalTime eveningTime
    ) {}

    public record TripStopInput(
        @NotNull Long stopId,
        @NotNull LocalTime time
    ) {}

    public record ReplaceStopsResult(
        Long routeId,
        Trip.TripType tripType,
        List<RouteStop> stops,
        int affectedStudents
    ) {}

    @Transactional(readOnly = true)
    public Long resolveRouteCollegeId(Long routeId) {
        return routeRepository.findById(routeId)
                .map(r -> r.getBus().getCollege().getId())
                .orElse(null);
    }

    @Transactional(readOnly = true)
    public Long resolveStopCollegeId(Long stopId) {
        Stop stop = entityManager.find(Stop.class, stopId);
        return stop != null ? stop.getCollege().getId() : null;
    }
}
