package com.bronzera.mybus.route;

import com.bronzera.mybus.audit.AdminAuditLogService;
import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.eta.StopArrivalPredictionService;
import com.bronzera.mybus.trip.Trip;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Clock;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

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
    private final StopArrivalPredictionService predictionService;
    private final Clock clock;
    private final AdminAuditLogService auditLogService;

    public RouteController(RouteService routeService, RoutePathService routePathService, StopArrivalPredictionService predictionService, Clock clock, AdminAuditLogService auditLogService) {
        this.routeService = routeService;
        this.routePathService = routePathService;
        this.predictionService = predictionService;
        this.clock = clock;
        this.auditLogService = auditLogService;
    }

    @GetMapping
    public List<RouteResponse> listRoutes(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(defaultValue = "false") boolean includeInactive
    ) {
        Long targetCollegeId = user.resolveCollege(collegeId);
        List<Route> routes = (includeInactive && user.isAdminOrOwner())
                ? routeService.listAllRoutesByCollege(targetCollegeId)
                : routeService.listRoutesByCollege(targetCollegeId);
        return routes.stream()
                .map(RouteResponse::from)
                .toList();
    }

    @PostMapping
    public ResponseEntity<RouteResponse> createRoute(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody CreateRouteRequest request
    ) {
        Route route = routeService.createRoute(request.busId(), request.name(), request.stops(), user);
        auditLogService.record(user.id(), "ROUTE_CREATED", "ROUTE", route.getId(), route.getBus().getCollege().getId(), "Created route " + route.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(RouteResponse.from(route));
    }

    @PatchMapping("/{routeId}")
    public RouteResponse updateRoute(
        @PathVariable Long routeId,
        @Valid @RequestBody UpdateRouteRequest request,
        @AuthenticationPrincipal AuthUser user
    ) {
        Route route = routeService.updateRoute(routeId, request.name(), request.active(), user);
        auditLogService.record(user.id(), "ROUTE_UPDATED", "ROUTE", route.getId(), route.getBus().getCollege().getId(), "Updated route " + route.getName() + " active=" + route.isActive());
        return RouteResponse.from(route);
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
        Map<Long, StopArrivalPredictionService.StopPrediction> predictions =
                predictionService.getPredictions(routeId, effectiveTrip);
        return routeService.getRouteStops(routeId, effectiveTrip, user).stream()
                .map(rs -> RouteStopResponse.from(rs, predictions.get(rs.getStop().getId())))
                .toList();
    }

    @PutMapping("/{routeId}/stops")
    public ReplaceStopsResponse replaceTripStops(
        @PathVariable Long routeId,
        @RequestParam(defaultValue = "false") boolean regeneratePath,
        @Valid @RequestBody ReplaceStopsRequest request,
        @AuthenticationPrincipal AuthUser user
    ) {
        RouteService.ReplaceStopsResult result = routeService.replaceTripStops(
            routeId,
            request.tripType(),
            request.stops(),
            user
        );
        if (regeneratePath) {
            routePathService.generateForAdmin(routeId, request.tripType().name(), user);
        }
        auditLogService.record(user.id(), "ROUTE_STOPS_REPLACED", "ROUTE", result.routeId(), routeService.resolveRouteCollegeId(result.routeId()), "Replaced " + result.stops().size() + " stops for " + result.tripType());
        return new ReplaceStopsResponse(
            result.routeId(),
            result.tripType(),
            result.stops().stream().map(RouteStopResponse::from).toList(),
            result.affectedStudents()
        );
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
        auditLogService.record(user.id(), "STOP_CREATED", "STOP", stop.getId(), targetCollegeId, "Created stop " + stop.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(StopResponse.from(stop));
    }

    @PatchMapping("/stops/{stopId}")
    public StopResponse updateStop(
        @PathVariable Long stopId,
        @Valid @RequestBody UpdateStopRequest request,
        @AuthenticationPrincipal AuthUser user
    ) {
        Stop stop = routeService.updateStop(
            stopId,
            request.name(),
            request.latitude(),
            request.longitude(),
            user
        );
        auditLogService.record(user.id(), "STOP_UPDATED", "STOP", stop.getId(), stop.getCollege().getId(), "Updated stop " + stop.getName());
        return StopResponse.from(stop);
    }

    @DeleteMapping("/stops/{stopId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteStop(
        @PathVariable Long stopId,
        @AuthenticationPrincipal AuthUser user
    ) {
        Long stopCollegeId = routeService.resolveStopCollegeId(stopId);
        routeService.deleteStop(stopId, user);
        auditLogService.record(user.id(), "STOP_DELETED", "STOP", stopId, stopCollegeId, "Deleted stop " + stopId);
    }

    public record CreateStopRequest(
        Long collegeId,
        @NotBlank @Size(max = 200) String name,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude
    ) {}

    public record UpdateStopRequest(
        @Size(max = 200) String name,
        @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude
    ) {}

    public record CreateRouteRequest(
        @NotNull Long busId,
        @NotBlank @Size(max = 200) String name,
        @NotEmpty List<RouteService.@Valid StopTimeInput> stops
    ) {}

    public record UpdateRouteRequest(
        @Size(max = 200) String name,
        Boolean active
    ) {}

    public record ReplaceStopsRequest(
        @NotNull Trip.TripType tripType,
        @NotEmpty @Valid List<RouteService.TripStopInput> stops
    ) {}

    public record ReplaceStopsResponse(
        Long routeId,
        Trip.TripType tripType,
        List<RouteStopResponse> stops,
        int affectedStudents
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
        LocalTime eveningTime,
        LocalTime typicalArrival,
        Integer sampleCount,
        Integer typicalDelayMinutes
    ) {
        public static RouteStopResponse from(RouteStop rs) {
            return from(rs, null);
        }

        public static RouteStopResponse from(RouteStop rs, StopArrivalPredictionService.StopPrediction prediction) {
            Stop s = rs.getStop();
            return new RouteStopResponse(
                s.getId(),
                s.getName(),
                s.getLatitude(),
                s.getLongitude(),
                rs.getSequenceOrder(),
                rs.getMorningTime(),
                rs.getEveningTime(),
                prediction != null ? prediction.typicalArrival() : null,
                prediction != null ? prediction.sampleCount() : null,
                prediction != null ? prediction.typicalDelayMinutes() : null
            );
        }
    }
}