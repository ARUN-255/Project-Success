package com.bronzera.mybus.storage;

import com.bronzera.mybus.auth.AuthUser;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/uploads")
public class UploadController {

    private final StorageService storageService;

    public UploadController(StorageService storageService) {
        this.storageService = storageService;
    }

    @PostMapping("/bus-photo")
    public StorageService.PresignedUploadResponse busPhotoUpload(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) Long collegeId,
            @Valid @RequestBody PresignRequest request
    ) {
        Long resolvedCollegeId = user.resolveCollege(collegeId);
        return storageService.createBusPhotoUpload(resolvedCollegeId, request.contentType());
    }

    @PostMapping("/bug-screenshot")
    public StorageService.PresignedUploadResponse bugScreenshotUpload(
            @Valid @RequestBody PresignRequest request
    ) {
        return storageService.createBugScreenshotUpload(request.contentType());
    }

    public record PresignRequest(@NotBlank String contentType) {}
}
