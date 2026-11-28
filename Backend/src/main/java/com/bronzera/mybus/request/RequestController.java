package com.bronzera.mybus.request;

import com.bronzera.mybus.trip.Trip;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/requests")
public class RequestController {

    private final RequestService requestService;

    public RequestController(RequestService requestService) {
        this.requestService = requestService;
    }

    @PostMapping
    public ResponseEntity<RequestService.RequestResponse> createRequest(@Valid @RequestBody CreateBusRequest request) {
        // TODO: take studentId from JWT token once JWT filter is added
        RequestService.RequestResponse response = requestService.createRequest(
            request.studentId(),
            request.routeId(),
            request.tripType()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/count")
    public CountResponse getRouteCount(
        @RequestParam Long routeId,
        @RequestParam Trip.TripType tripType,
        @RequestParam(required = false) LocalDate date
    ) {
        return new CountResponse(requestService.getRouteCount(routeId, date, tripType));
    }

    @GetMapping
    public List<RequestService.RequestSummary> listByCollege(
        @RequestParam Long collegeId,
        @RequestParam(required = false) LocalDate date
    ) {
        return requestService.listRequestsByCollege(collegeId, date);
    }

    @GetMapping("/alerts")
    public List<RequestService.AlertResponse> listUnresolvedAlerts(@RequestParam Long collegeId) {
        return requestService.listUnresolvedAlerts(collegeId);
    }

    @PatchMapping("/alerts/{id}/resolve")
    public RequestService.AlertResponse resolveAlert(@PathVariable Long id) {
        return requestService.resolveAlert(id);
    }

    public record CreateBusRequest(
        @NotNull Long studentId,
        @NotNull Long routeId,
        @NotNull Trip.TripType tripType
    ) {}

    public record CountResponse(long count) {}
}