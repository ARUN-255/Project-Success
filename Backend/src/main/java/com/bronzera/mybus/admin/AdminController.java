package com.bronzera.mybus.admin;

import com.bronzera.mybus.auth.AuthUser;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.server.ResponseStatusException;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admins")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping
    public List<AdminService.AdminResponse> listAdmins(@RequestParam(required = false) Long collegeId) {
        return adminService.listAdmins(collegeId);
    }

    @PostMapping
    public ResponseEntity<AdminService.AdminResponse> createAdmin(@Valid @RequestBody CreateAdminRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminService.createAdmin(request.collegeId(), request.email(), request.password(), request.owner()));
    }

    @PatchMapping("/{id}/active")
    public AdminService.AdminResponse setActive(
        @PathVariable Long id,
        @RequestParam boolean active,
        @AuthenticationPrincipal AuthUser user
    ) {
        if (user.id().equals(id) && !active) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot deactivate your own account");
        }
        return adminService.setActive(id, active);
    }

    @PostMapping("/{id}/reset-password")
    public AdminService.AdminResponse resetPassword(
        @PathVariable Long id,
        @Valid @RequestBody ResetAdminPasswordRequest request,
        @AuthenticationPrincipal AuthUser user
    ) {
        boolean selfReset = user.id().equals(id);
        if (!"OWNER".equals(user.role()) && !selfReset) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only change your own password");
        }
        return adminService.resetPassword(id, request.newPassword(), request.currentPassword(), selfReset);
    }

    @PostMapping("/{id}/request-owner-access")
    public AdminService.AdminResponse requestOwnerAccess(
        @PathVariable Long id,
        @AuthenticationPrincipal AuthUser user
    ) {
        if (!user.id().equals(id)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only request owner access for your own account");
        }
        return adminService.requestOwnerAccess(id);
    }

    public record ResetAdminPasswordRequest(
        @NotBlank @Size(min = 8, max = 100) String newPassword,
        String currentPassword
    ) {}

    public record CreateAdminRequest(
        Long collegeId,
        @NotBlank @Email @Size(max = 200) String email,
        @NotBlank @Size(min = 8, max = 100) String password,
        boolean owner
    ) {}
}
