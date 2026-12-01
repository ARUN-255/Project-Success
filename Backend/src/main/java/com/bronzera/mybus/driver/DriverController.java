package com.bronzera.mybus.driver;

import com.bronzera.mybus.auth.AuthUser;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.data.domain.Page;
import org.springframework.security.core.annotation.AuthenticationPrincipal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/drivers")
public class DriverController {
    private final DriverService driverService;

    public DriverController(DriverService driverService){
        this.driverService = driverService;
    }

    @PatchMapping("/{id}/active")
    public DriverService.DriverResponse setActive(
            @PathVariable Long id,
            @RequestParam boolean active,
            @AuthenticationPrincipal AuthUser user
    ){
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
            request.loginId(),
            request.name(),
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
    ){
        return driverService.resetPassword(id, request.newPassword(), user);
    }

    public record ResetPasswordRequest(
    @NotBlank @Size(min = 8, max = 100) String newPassword) {}

    public record CreateDriverRequest(
        Long collegeId,
        @NotBlank @Size(max = 50) String loginId, 
        @NotBlank @Size(max = 200) String name, 
        @NotBlank @Size(min = 8, max = 100) String password, 
        @NotNull LocalDate dob) {}

}