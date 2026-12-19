package com.bronzera.mybus.bus;

import com.bronzera.mybus.auth.AuthUser;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

@RestController
@RequestMapping("/api/v1/buses")
public class BusController {

    private final BusService busService;
    private final BusImportService busImportService;

    public BusController(BusService busService, BusImportService busImportService) {
        this.busService = busService;
        this.busImportService = busImportService;
    }

    @GetMapping
    public List<BusResponse> listBuses(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(defaultValue = "false") boolean includeInactive
    ) {
        Long targetCollegeId = user.resolveCollege(collegeId);
        List<Bus> buses = includeInactive
                ? busService.listAllBuses(targetCollegeId)
                : busService.listActiveBuses(targetCollegeId);
        return buses.stream().map(BusResponse::from).toList();
    }

    @PostMapping
    public ResponseEntity<BusResponse> createBus(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody CreateBusRequest request
    ) {
        Long targetCollegeId = user.resolveCollege(request.collegeId());
        Bus bus = busService.createBus(
            targetCollegeId,
            request.busNumber(),
            request.registrationNumber(),
            request.busType(),
            request.photoUrl()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(BusResponse.from(bus));
    }

    @PostMapping("/import")
    public BusImportService.ImportResult importCsv(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(defaultValue = "true") boolean dryRun,
        @RequestParam("file") MultipartFile file
    ) {
        if (collegeId != null) user.assertCollegeAccess(collegeId);
        Long targetCollegeId = user.resolveCollege(collegeId);
        return busImportService.processCsv(user.id(), targetCollegeId, file, dryRun);
    }

    @PatchMapping("/{id}/active")
    public BusResponse setActive(
            @PathVariable Long id,
            @RequestParam boolean active,
            @AuthenticationPrincipal AuthUser user
    ) {
        return BusResponse.from(busService.setActive(id, active, user));
    }

    public record CreateBusRequest(
        Long collegeId,
        @NotBlank @Size(max = 30) String busNumber,
        @NotBlank @Size(max = 30) String registrationNumber,
        @NotBlank @Pattern(regexp = "AC|NON_AC", message = "busType must be AC or NON_AC") String busType,
        @Size(max = 500) String photoUrl
    ) {}

    public record BusResponse(
        Long id,
        Long collegeId,
        String busNumber,
        String registrationNumber,
        String busType,
        String photoUrl,
        boolean active
    ) {
        public static BusResponse from(Bus bus) {
            return new BusResponse(
                bus.getId(),
                bus.getCollege().getId(),
                bus.getBusNumber(),
                bus.getRegistrationNumber(),
                bus.getBusType(),
                bus.getPhotoUrl(),
                bus.isActive()
            );
        }
    }
}