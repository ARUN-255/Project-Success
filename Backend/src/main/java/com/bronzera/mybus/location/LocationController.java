package com.bronzera.mybus.location;

import com.bronzera.mybus.auth.AuthUser;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/locations")
public class LocationController {

    private final LocationService locationService;

    public LocationController(LocationService locationService) {
        this.locationService = locationService;
    }

    @PostMapping("/driver-ping")
    public ResponseEntity<Void> driverPing(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody DriverPingRequest request
    ) {
        locationService.recordDriverPing(
            request.tripId(),
            user.id(),
            request.latitude(),
            request.longitude(),
            request.speedMps(),
            request.accuracy(),
            request.clientTimeMs()
        );
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/student-ping")
    public ResponseEntity<Void> studentPing(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody StudentPingRequest request
    ) {
        locationService.recordStudentPing(
            request.routeId(),
            user.id(),
            request.latitude(),
            request.longitude(),
            request.speedMps(),
            request.accuracy(),
            request.clientTimeMs()
        );
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/live")
    public ResponseEntity<LocationService.LiveLocationResponse> getLive(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long tripId,
        @RequestParam(required = false) Long routeId
    ) {
        LocationService.LiveLocationResponse live = (routeId != null)
                ? locationService.getLiveLocationByRoute(routeId, user)
                : locationService.getLiveLocation(tripId, user);
        return live != null ? ResponseEntity.ok(live) : ResponseEntity.noContent().build();
    }

    public record DriverPingRequest(
        @NotNull Long tripId,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude,
        Double speedMps,
        Double accuracy,
        Long clientTimeMs
    ) {}

    public record StudentPingRequest(
        @NotNull Long routeId,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude,
        Double speedMps,
        Double accuracy,
        Long clientTimeMs
    ) {}
}