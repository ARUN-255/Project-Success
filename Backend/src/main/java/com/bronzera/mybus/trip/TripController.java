package com.bronzera.mybus.trip;

import com.bronzera.mybus.eta.EtaService;
import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.export.CsvExportSupport;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import java.io.BufferedWriter;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/trips")
public class TripController {

    private final TripService tripService;
    private final EtaService etaService;

    public TripController(TripService tripService , EtaService etaService){
        this.tripService = tripService;
        this.etaService = etaService;
    }

    @PostMapping("/start")
    public ResponseEntity<TripService.TripResponse> startTrip(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody StartTripRequest request
    ){
        String deviceId = user.deviceId() != null ? user.deviceId() : request.deviceId();
        TripService.TripResponse response = tripService.startTrip(request.routeId(), user.id(), deviceId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/{id}/end")
    public TripService.TripResponse endTrip(@PathVariable Long id, @AuthenticationPrincipal AuthUser user){
        return tripService.endTrip(id, user);
    }

    @GetMapping("/active")
    public ResponseEntity<TripService.TripResponse> getActiveTrip(
        @RequestParam Long routeId,
        @AuthenticationPrincipal AuthUser user
    ){
        TripService.TripResponse active = tripService.getActiveTrip(routeId, user);
        return active != null ? ResponseEntity.ok(active) : ResponseEntity.noContent().build();
    }

    @GetMapping("/history")
    public TripService.TripHistoryPage getTripHistory(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(required = false) Long routeId,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ){
        if (collegeId != null) {
            user.assertCollegeAccess(collegeId);
        }
        Long resolvedCollegeId = user.resolveCollege(collegeId);
        return tripService.getTripHistory(resolvedCollegeId, routeId, from, to, page, size, user);
    }

    @GetMapping("/eta")
    public EtaService.EtaResponse getEta(
        @RequestParam Long routeId,
        @RequestParam Long stopId,
        @AuthenticationPrincipal AuthUser user
    ){
        Trip.TripType tripType = tripService.detectCurrentOrNextTripType(routeId);
        return etaService.estimateEta(routeId, stopId, tripType, user);
    }

    public record StartTripRequest(@NotNull Long routeId, String deviceId) {}

    @GetMapping("/history/export")
    public ResponseEntity<StreamingResponseBody> exportTripHistory(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(required = false) Long routeId,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        if (collegeId != null) {
            user.assertCollegeAccess(collegeId);
        }
        Long resolvedCollegeId = user.resolveCollege(collegeId);
        StreamingResponseBody body = outputStream -> {
            try (BufferedWriter writer = new BufferedWriter(new OutputStreamWriter(outputStream, StandardCharsets.UTF_8))) {
                CsvExportSupport.writeRow(writer, "trip_id", "route_id", "route_name", "bus_number", "driver_name", "trip_type", "status", "started_at", "ended_at", "ended_by", "duration_minutes");
                int page = 0;
                TripService.TripHistoryPage slice;
                do {
                    slice = tripService.getTripHistory(resolvedCollegeId, routeId, from, to, page, 200, user);
                    for (TripService.TripHistoryItem item : slice.content()) {
                        CsvExportSupport.writeRow(writer,
                                item.tripId(),
                                item.routeId(),
                                item.routeName(),
                                item.busNumber(),
                                item.driverName(),
                                item.tripType(),
                                item.status(),
                                item.startedAt(),
                                item.endedAt(),
                                item.endedBy(),
                                item.durationMinutes());
                    }
                    writer.flush();
                    page++;
                } while (page < slice.totalPages());
            }
        };
        return CsvExportSupport.csvResponse("trips-history.csv", body);
    }
}
