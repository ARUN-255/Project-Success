package com.bronzera.mybus.bugreport;

import com.bronzera.mybus.auth.AuthUser;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/bug-reports")
public class BugReportController {

    private final BugReportService bugReportService;

    public BugReportController(BugReportService bugReportService) {
        this.bugReportService = bugReportService;
    }

    @PostMapping
    public ResponseEntity<BugReportService.BugReportResponse> submitReport(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody CreateBugReportRequest request
    ) {
        BugReportService.BugReportResponse response = bugReportService.submitReport(
            request.appName(),
            request.appVersion(),
            request.deviceInfo(),
            user.id(),
            user.role(),
            request.description(),
            request.screenshotUrl()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    public Page<BugReportService.BugReportResponse> listReports(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "50") int size
    ) {
        return bugReportService.listReports(page, size);
    }

    public record CreateBugReportRequest(
        @NotBlank @Size(max = 50) String appName,
        @Size(max = 30) String appVersion,
        @Size(max = 255) String deviceInfo,
        @NotBlank @Size(max = 5000) String description,
        @Size(max = 500) @Pattern(regexp = "^https://.*", message = "screenshotUrl must start with https://") String screenshotUrl
    ) {}
}