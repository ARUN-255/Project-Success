package com.bronzera.mybus.bugreport;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/bug-reports")
public class BugReportController{

    private final BugReportService bugReportService;

    public BugReportController(BugReportService bugReportService){
        this.bugReportService = bugReportService;
    }

    @PostMapping
    public ResponseEntity<BugReportService.BugReportResponse> submitReport(
        @Valid @RequestBody CreateBugReportRequest request
    ) {

        //TODO: take reporter and role from JWT token once JWT filter is added
        BugReportService.BugReportResponse response = bugReportService.submitReport(
            request.appName(),
            request.appVersion(),
            request.deviceInfo(),
            request.reporterId(),
            request.role(),
            request.description(),
            request.screenshotUrl()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    public Page<BugReportService.BugReportResponse> listReports(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "50") int size 
    ){
        //TODO: restrict to OWNER role once JWT filter is added
        return bugReportService.listReports(page, size);
    }

    public record CreateBugReportRequest(
        @NotBlank @Size(max = 50) String appName,
        @Size(max = 30) String appVersion,
        @Size(max = 255) String deviceInfo,
        Long reporterId,
        @NotBlank @Size(max = 20) String role,
        @NotBlank @Size(max = 5000) String description,
        @Size(max = 10000) String screenshotUrl
    ) {}
}