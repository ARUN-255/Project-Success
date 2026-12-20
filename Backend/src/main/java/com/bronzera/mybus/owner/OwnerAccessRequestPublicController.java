package com.bronzera.mybus.owner;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OwnerAccessRequestPublicController {

    private final OwnerPortalService ownerPortalService;

    public OwnerAccessRequestPublicController(OwnerPortalService ownerPortalService) {
        this.ownerPortalService = ownerPortalService;
    }

    @PostMapping("/api/v1/auth/admin/request-access")
    public ResponseEntity<OwnerPortalService.AccessRequestResponse> requestAccess(
            @Valid @RequestBody SubmitAccessRequestBody body
    ) {
        OwnerPortalService.AccessRequestResponse created = ownerPortalService.submitAccessRequest(
                body.collegeId(),
                body.email(),
                body.name(),
                body.password(),
                body.inviteCode()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    public record SubmitAccessRequestBody(
            @NotNull Long collegeId,
            @NotBlank @Email @Size(max = 200) String email,
            @NotBlank @Size(max = 200) String name,
            @NotBlank @Size(min = 8, max = 100) String password,
            @NotBlank @Size(min = 6, max = 6) String inviteCode
    ) {}
}
