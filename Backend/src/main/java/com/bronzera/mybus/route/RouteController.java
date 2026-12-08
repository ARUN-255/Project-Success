package com.bronzera.mybus.route;

import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.trip.Trip;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Clock;
import java.time.LocalTime;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/v1/routes")
public class RouteController {

    private final RouteService routeService;
    private final RoutePathService routePathService;
    private final Clock clock;

    public RouteController(RouteService routeService, RoutePathService routePathService, Clock clock) {
        this.routeService = routeService;
        this.routePathService = routePathService;
        this.clock = clock;
    }

    @GetMapping
    public List<RouteResponse> listRoutes(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId
    ) {
        Long targetCollegeId = user.resolveCollege(collegeId);
        return routeService.listRoutesByCollege(targetCollegeId).stream()
                .map(RouteResponse::from)
                .toList();
    }

    @PostMapping
    public ResponseEntity<RouteResponse> createRoute(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody CreateRouteRequest request
    ) {
        Route route = routeService.createRoute(request.busId(), request.name(), request.stops(), user);
        return ResponseEntity.status(HttpStatus.CREATED).body(RouteResponse.from(route));
    }

    @GetMapping("/{routeId}/stops")
    public List<RouteStopResponse> getRouteStops(
        @PathVariable Long routeId,
        @RequestParam(required = false) Trip.TripType trip,
        @RequestParam(defaultValue = "false") boolean evening,
        @AuthenticationPrincipal AuthUser user
    ) {
        Trip.TripType effectiveTrip = trip != null
                ? trip
                : (evening ? Trip.TripType.EVENING : Trip.TripType.MORNING);
        return routeService.getRouteStops(routeId, effectiveTrip, user).stream()
                .map(RouteStopResponse::from)
                .toList();
    }

    @GetMapping("/{routeId}/path")
    public RoutePathService.RoutePathResponse getRoutePath(
        @PathVariable Long routeId,
        @RequestParam(required = false) Trip.TripType trip,
        @AuthenticationPrincipal AuthUser user
    ) {
        Trip.TripType effectiveTrip = trip != null
                ? trip
                : (LocalTime.now(clock).isBefore(LocalTime.NOON) ? Trip.TripType.MORNING : Trip.TripType.EVENING);
        return routePathService.getPath(routeId, effectiveTrip, user);
    }

    @GetMapping("/stops")
    public List<StopResponse> listStops(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId
    ) {
        Long targetCollegeId = user.resolveCollege(collegeId);
        return routeService.listStopsByCollege(targetCollegeId).stream()
                .map(StopResponse::from)
                .toList();
    }

    @PostMapping("/stops")
    public ResponseEntity<StopResponse> createStop(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody CreateStopRequest request
    ) {
        Long targetCollegeId = user.resolveCollege(request.collegeId());
        Stop stop = routeService.createStop(
            targetCollegeId,
            request.name(),
            request.latitude(),
            request.longitude()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(StopResponse.from(stop));
    }

    public record CreateStopRequest(
        Long collegeId,
        @NotBlank @Size(max = 200) String name,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude
    ) {}

    public record CreateRouteRequest(
        @NotNull Long busId,
        @NotBlank @Size(max = 200) String name,
        @NotEmpty List<RouteService.@Valid StopTimeInput> stops
    ) {}

    public record RouteResponse(Long id, Long busId, String name, boolean active) {
        public static RouteResponse from(Route route) {
            return new RouteResponse(route.getId(), route.getBus().getId(), route.getName(), route.isActive());
        }
    }

    public record StopResponse(Long id, String name, double latitude, double longitude) {
        public static StopResponse from(Stop stop) {
            return new StopResponse(stop.getId(), stop.getName(), stop.getLatitude(), stop.getLongitude());
        }
    }

    public record RouteStopResponse(
        Long stopId,
        String stopName,
        double latitude,
        double longitude,
        int sequenceOrder,
        LocalTime morningTime,
        LocalTime eveningTime
    ) {
        public static RouteStopResponse from(RouteStop rs) {
            Stop s = rs.getStop();
            return new RouteStopResponse(
                s.getId(),
                s.getName(),
                s.getLatitude(),
                s.getLongitude(),
                rs.getSequenceOrder(),
                rs.getMorningTime(),
                rs.getEveningTime()
            );
        }
    }
}