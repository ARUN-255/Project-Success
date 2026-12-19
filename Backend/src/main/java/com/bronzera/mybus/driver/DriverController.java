package com.bronzera.mybus.driver;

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

    public DriverController(DriverService driverService, DriverImportService driverImportService) {
        this.driverService = driverService;
        this.driverImportService = driverImportService;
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
        return driverImportService.processCsv(user.id(), targetCollegeId, file, dryRun);
    }

    @PatchMapping("/{id}/active")
    public DriverService.DriverResponse setActive(
            @PathVariable Long id,
            @RequestParam boolean active,
            @AuthenticationPrincipal AuthUser user
    ) {
        return driverService.setActive(id, active, user);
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
        return ResponseEntity.status(HttpStatus.CREATED).body(driver);
    }

    @PostMapping("/{id}/reset-password")
    public DriverService.DriverResponse resetPassword(
            @PathVariable Long id,
            @Valid @RequestBody ResetPasswordRequest request,
            @AuthenticationPrincipal AuthUser user
    ) {
        return driverService.resetPassword(id, request.newPassword(), user);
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