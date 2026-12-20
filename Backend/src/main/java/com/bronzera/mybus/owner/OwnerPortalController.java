package com.bronzera.mybus.owner;

import com.bronzera.mybus.auth.AuthUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/owner")
public class OwnerPortalController {

    private final OwnerPortalService ownerPortalService;

    public OwnerPortalController(OwnerPortalService ownerPortalService) {
        this.ownerPortalService = ownerPortalService;
    }

    @GetMapping("/dashboard")
    public OwnerPortalService.OwnerDashboardResponse getDashboard() {
        return ownerPortalService.getDashboard();
    }

    @GetMapping("/invite-codes")
    public List<OwnerPortalService.InviteCodeResponse> listInviteCodes() {
        return ownerPortalService.listInviteCodes();
    }

    @PostMapping("/invite-codes")
    public ResponseEntity<OwnerPortalService.InviteCodeResponse> generateInviteCode(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(defaultValue = "7") int expiresInDays
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ownerPortalService.generateInviteCode(user.id(), expiresInDays));
    }

    @GetMapping("/access-requests")
    public List<OwnerPortalService.AccessRequestResponse> listAccessRequests(
            @RequestParam(required = false) String status
    ) {
        return ownerPortalService.listAccessRequests(status);
    }

    @PostMapping("/access-requests/{id}/approve")
    public OwnerPortalService.AccessRequestResponse approveRequest(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthUser user
    ) {
        return ownerPortalService.approveRequest(id, user.id());
    }

    @PostMapping("/access-requests/{id}/deny")
    public OwnerPortalService.AccessRequestResponse denyRequest(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthUser user
    ) {
        return ownerPortalService.denyRequest(id, user.id());
    }
}
