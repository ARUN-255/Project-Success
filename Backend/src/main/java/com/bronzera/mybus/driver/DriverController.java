package com.bronzera.mybus.driver;

import com.bronzera.mybus.audit.AdminAuditLogService;
import com.bronzera.mybus.auth.AuthUser;

import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/drivers")
public class DriverController {
    private final DriverService driverService;
    private final DriverImportService driverImportService;
    private final AdminAuditLogService auditLogService;

    public DriverController(DriverService driverService, DriverImportService driverImportService, AdminAuditLogService auditLogService) {
        this.driverService = driverService;
        this.driverImportService = driverImportService;
        this.auditLogService = auditLogService;
    }

    @PostMapping("/import")
    public DriverImportService.ImportResult importCsv(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(defaultValue = "true") boolean dryRun,
        @RequestParam("file") MultipartFile file
    ) {
        if (collegeId != null) user.assertCollegeAccess(collegeId);
        Long targetCollegeId = user.resolveCollege(collegeId);
        DriverImportService.ImportResult result = driverImportService.processCsv(user.id(), targetCollegeId, file, dryRun);
        if (!dryRun) {
            auditLogService.record(user.id(), "DRIVER_CSV_IMPORTED", "DRIVER", null, targetCollegeId, "Imported " + result.validCount() + " drivers from CSV");
        }
        return result;
    }

    @PatchMapping("/{id}/active")
    public DriverService.DriverResponse setActive(
            @PathVariable Long id,
            @RequestParam boolean active,
            @AuthenticationPrincipal AuthUser user
    ) {
        DriverService.DriverResponse updated = driverService.setActive(id, active, user);
        auditLogService.record(user.id(), active ? "DRIVER_ACTIVATED" : "DRIVER_DEACTIVATED", "DRIVER", updated.id(), updated.collegeId(), (active ? "Activated" : "Deactivated") + " driver " + updated.id());
        return updated;
    }

    @GetMapping
    public Page<DriverService.DriverResponse> listDrivers(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) Long collegeId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size
    ) {
        Long targetCollegeId = user.resolveCollege(collegeId);
        return driverService.listDrivers(targetCollegeId, page, size);
    }

    @PostMapping
    public ResponseEntity<DriverService.DriverResponse> createDriver(
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody CreateDriverRequest request
    ) {
        Long targetCollegeId = user.resolveCollege(request.collegeId());
        DriverService.DriverResponse driver = driverService.createDriver(
                targetCollegeId,
                request.email(),
                request.name(),
                request.loginId(),
                request.password(),
                request.dob()
        );
        auditLogService.record(user.id(), "DRIVER_CREATED", "DRIVER", driver.id(), targetCollegeId, "Created driver " + driver.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(driver);
    }

    @PostMapping("/{id}/reset-password")
    public DriverService.DriverResponse resetPassword(
            @PathVariable Long id,
            @Valid @RequestBody ResetPasswordRequest request,
            @AuthenticationPrincipal AuthUser user
    ) {
        DriverService.DriverResponse updated = driverService.resetPassword(id, request.newPassword(), user);
        auditLogService.record(user.id(), "DRIVER_PASSWORD_RESET", "DRIVER", updated.id(), updated.collegeId(), "Reset password for driver " + updated.id());
        return updated;
    }

    public record ResetPasswordRequest(
            @NotBlank @Size(min = 8, max = 100) String newPassword) {}

    public record CreateDriverRequest(
            Long collegeId,
            @NotBlank @Email @Size(max = 255) String email,
            @NotBlank @Size(max = 200) String name,
            @Size(max = 50) String loginId,
            @Size(min = 8, max = 100) String password,
            LocalDate dob) {}
}