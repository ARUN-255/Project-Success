package com.bronzera.mybus.bugreport;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;

@Service
public class BugReportService{

    private final BugReportRepository bugReportRepository;
    private final EmailService emailService;
    private final String ownerEmail;

    public BugReportService(
        BugReportRepository bugReportRepository,
        EmailService emailService,
        @Value("${app.owner-email:${OWNER_EMAIL:}}") String ownerEmail
    ){
        this.bugReportRepository = bugReportRepository;
        this.emailService = emailService;
        this.ownerEmail = ownerEmail;
    }

    @Transactional
    public BugReportResponse submitReport(
        String appName,
        String appVersion,
        String deviceInfo,
        Long reporterId,
        String role,
        String description,
        String screenshotUrl
    ){
        if(appName == null || appName.isBlank() || role == null || role.isBlank() || description == null || description.isBlank()){
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "appName, role, and description are required");
        }

        BugReport report = new BugReport();
        report.setAppName(appName.trim());
        report.setAppVersion(trimToNull(appVersion));
        report.setDeviceInfo(trimToNull(deviceInfo));
        report.setReporterId(reporterId);
        report.setRole(role.trim().toUpperCase());
        report.setDescription(description.trim());
        report.setScreenshotUrl(trimToNull(screenshotUrl));
        report = bugReportRepository.save(report);

        String subject = "[MyBus Bug]" + report.getAppName()
        + (report.getAppVersion() != null ? " v" + report.getAppVersion() : "")
        + " (" + report.getRole() + ")";

        String body = "Report ID: " + report.getId()
        + "\nApp: " + report.getAppName()
        + "\nVersion: " + (report.getAppVersion() != null ? report.getAppVersion() : "-")
        + "\nRole: " + report.getRole()
        + "\nReporter ID: " + (report.getReporterId() != null ? report.getReporterId() : "-")
        + "\nDevice: " + (report.getDeviceInfo() != null ? report.getDeviceInfo() : "-")
        + "\nScreenshot: " + (report.getScreenshotUrl() != null ? report.getScreenshotUrl() : "-")
        + "\n\nDescription:\n" + report.getDescription();

        if(emailService.send(ownerEmail, subject, body)){
            report.setEmailed(true);
            report = bugReportRepository.save(report);
        }
        return BugReportResponse.from(report);
    }

    @Transactional(readOnly = true)
    public Page<BugReportResponse> listReports(int page, int size){
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        return bugReportRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(safePage, safeSize))
        .map(BugReportResponse::from);
    }

    private String trimToNull(String value){
        if(value == null) return  null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public record BugReportResponse(
        Long id,
        String appName,
        String appVersion,
        String deviceInfo,
        Long reporterId,
        String role,
        String description,
        String screenshotUrl,
        boolean emailed,
        OffsetDateTime createdAt
    ){
        public static BugReportResponse from(BugReport r){
            return new BugReportResponse(
                r.getId(),
                r.getAppName(),
                r.getAppVersion(),
                r.getDeviceInfo(),
                r.getReporterId(),
                r.getRole(),
                r.getDescription(),
                r.getScreenshotUrl(),
                r.isEmailed(),
                r.getCreatedAt()
            );
        }
    }
}