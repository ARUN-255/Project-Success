package com.bronzera.mybus.college;

import com.bronzera.mybus.audit.AdminAuditLogService;
import com.bronzera.mybus.auth.AuthUser;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

@RestController
@RequestMapping("/api/v1/colleges")
public class CollegeController {

    private final CollegeService collegeService;
    private final AdminAuditLogService auditLogService;

    public CollegeController(CollegeService collegeService, AdminAuditLogService auditLogService) {
        this.collegeService = collegeService;
        this.auditLogService = auditLogService;
    }

    @GetMapping
    public List<CollegeService.CollegeResponse> listColleges() {
        return collegeService.listColleges();
    }

    @GetMapping("/{id}")
    public CollegeService.CollegeResponse getCollege(@PathVariable Long id) {
        return collegeService.getCollege(id);
    }

    @PostMapping
    public ResponseEntity<CollegeService.CollegeResponse> createCollege(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody CreateCollegeRequest request
    ) {
        CollegeService.CollegeResponse created = collegeService.createCollege(
                request.name(), request.emailDomain(), request.timezone());
        auditLogService.record(user.id(), "COLLEGE_CREATED", "COLLEGE", created.id(), created.id(),
                "Created college " + created.name());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/{id}")
    public CollegeService.CollegeResponse updateCollege(
        @PathVariable Long id,
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody UpdateCollegeRequest request
    ) {
        CollegeService.CollegeResponse updated = collegeService.updateCollege(
                id, request.name(), request.emailDomain(), request.timezone());
        auditLogService.record(user.id(), "COLLEGE_UPDATED", "COLLEGE", updated.id(), updated.id(),
                "Updated college " + updated.name());
        return updated;
    }

    @PatchMapping("/{id}/active")
    public CollegeService.CollegeResponse setActive(
        @PathVariable Long id,
        @RequestParam boolean active,
        @AuthenticationPrincipal AuthUser user
    ) {
        CollegeService.CollegeResponse updated = collegeService.setActive(id, active);
        auditLogService.record(user.id(), active ? "COLLEGE_ACTIVATED" : "COLLEGE_DEACTIVATED", "COLLEGE",
                updated.id(), updated.id(), (active ? "Activated" : "Deactivated") + " college " + updated.name());
        return updated;
    }

    public record CreateCollegeRequest(
        @NotBlank @Size(max = 200) String name,
        @NotBlank @Size(max = 100) @Pattern(regexp = "^[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$", message = "Use a bare domain like gct.ac.in") String emailDomain,
        @Size(max = 64) String timezone
    ) {}

    public record UpdateCollegeRequest(
        @Size(max = 200) String name,
        @Size(max = 100) @Pattern(regexp = "^[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$", message = "Use a bare domain like gct.ac.in") String emailDomain,
        @Size(max = 64) String timezone
    ) {}
}
