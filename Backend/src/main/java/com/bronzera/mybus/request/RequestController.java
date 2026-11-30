package com.bronzera.mybus.request;

import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.trip.Trip;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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
    public ResponseEntity<RequestService.RequestResponse> createRequest(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody CreateBusRequest request
    ) {
        RequestService.RequestResponse response = requestService.createRequest(
            user.id(),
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
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(required = false) LocalDate date
    ) {
        Long targetCollegeId = (user.isOwner() && collegeId != null) ? collegeId : user.collegeId();
        return requestService.listRequestsByCollege(targetCollegeId, date);
    }

    @GetMapping("/alerts")
    public List<RequestService.AlertResponse> listUnresolvedAlerts(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId
    ) {
        Long targetCollegeId = (user.isOwner() && collegeId != null) ? collegeId : user.collegeId();
        return requestService.listUnresolvedAlerts(targetCollegeId);
    }

    @PatchMapping("/alerts/{id}/resolve")
    public RequestService.AlertResponse resolveAlert(
        @PathVariable Long id,
        @AuthenticationPrincipal AuthUser user
    ) {
        return requestService.resolveAlert(id, user.isOwner() ? null : user.collegeId());
    }

    public record CreateBusRequest(
        @NotNull Long routeId,
        @NotNull Trip.TripType tripType
    ) {}

    public record CountResponse(long count) {}
}