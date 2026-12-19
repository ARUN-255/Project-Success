package com.bronzera.mybus.bus;

import com.bronzera.mybus.audit.AdminAuditLogService;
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
    private final AdminAuditLogService auditLogService;

    public BusController(BusService busService, BusImportService busImportService, AdminAuditLogService auditLogService) {
        this.busService = busService;
        this.busImportService = busImportService;
        this.auditLogService = auditLogService;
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
        if (request.collegeId() != null) user.assertCollegeAccess(request.collegeId());
        Long targetCollegeId = user.resolveCollege(request.collegeId());
        Bus bus = busService.createBus(
            targetCollegeId,
            request.busNumber(),
            request.registrationNumber(),
            request.busType(),
            request.photoUrl()
        );
        auditLogService.record(user.id(), "BUS_CREATED", "BUS", bus.getId(), targetCollegeId, "Created bus " + bus.getBusNumber());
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
        BusImportService.ImportResult result = busImportService.processCsv(user.id(), targetCollegeId, file, dryRun);
        if (!dryRun) {
            auditLogService.record(user.id(), "BUS_CSV_IMPORTED", "BUS", null, targetCollegeId, "Imported " + result.validCount() + " buses from CSV");
        }
        return result;
    }

    @PatchMapping("/{id}/active")
    public BusResponse setActive(
            @PathVariable Long id,
            @RequestParam boolean active,
            @AuthenticationPrincipal AuthUser user
    ) {
        Bus updated = busService.setActive(id, active, user);
        auditLogService.record(user.id(), active ? "BUS_ACTIVATED" : "BUS_DEACTIVATED", "BUS", updated.getId(), updated.getCollege().getId(), (active ? "Activated" : "Deactivated") + " bus " + updated.getBusNumber());
        return BusResponse.from(updated);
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