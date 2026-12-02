package com.bronzera.mybus.bugreport;

import com.bronzera.mybus.storage.StorageService;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.data.redis.core.StringRedisTemplate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.OffsetDateTime;
import java.time.Duration;

@Service
public class BugReportService{

    private static final Logger log = LoggerFactory.getLogger(BugReportService.class);
    
    private final BugReportRepository bugReportRepository;
    private final EmailService emailService;
    private final StringRedisTemplate redisTemplate;
    private final String ownerEmail;
    private final StorageService storageService;

    public BugReportService(
        BugReportRepository bugReportRepository,
        EmailService emailService,
        StringRedisTemplate redisTemplate,
        StorageService storageService,
        @Value("${app.owner.bug-report-email:}") String ownerEmail
    ){
        this.bugReportRepository = bugReportRepository;
        this.emailService = emailService;
        this.redisTemplate = redisTemplate;
        this.ownerEmail = ownerEmail;
        this.storageService = storageService;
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
        storageService.assertOwnMediaUrl(screenshotUrl);

        boolean rateLimited = false;
        try {

        String key = "bugreport:rate:" + (reporterId != null ? reporterId : "anon");
        Long n = redisTemplate.opsForValue().increment(key);
        
            if (n != null && n == 1L) {
            redisTemplate.expire(key, Duration.ofHours(1));
        }

        if (n != null && n > 10L) {
            rateLimited = true;
            }
        } catch (Exception e) {
            log.debug("Redis rate-limit check failed for bug report: {}", e.getMessage());
    }
        if (rateLimited) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many reports. Try again later");
        }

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

        String body = "Report ID: " + report.getId()
        + "\nApp: " + report.getAppName()
        + "\nVersion: " + (report.getAppVersion() != null ? report.getAppVersion() : "-")
        + "\nRole: " + report.getRole()
        + "\nReporter ID: " + (report.getReporterId() != null ? report.getReporterId() : "-")
        + "\nDevice: " + (report.getDeviceInfo() != null ? report.getDeviceInfo() : "-")
        + "\nScreenshot: " + (report.getScreenshotUrl() != null ? report.getScreenshotUrl() : "-")
        + "\n\nDescription:\n" + report.getDescription();

        String safeApp = report.getAppName().replaceAll("[\\r\\n]", " ");
        String safeVer = report.getAppVersion() != null ? report.getAppVersion().replaceAll("[\\r\\n]", " ") : null;
        String safeRole = report.getRole().replaceAll("[\\r\\n]", " ");
        String subject = "[MyBus Bug] " + safeApp
        + (safeVer != null ? " v" + safeVer : "")
        + " (" + safeRole + ")";

    if (emailService.send(ownerEmail, subject, body)) {
         report.setEmailed(true);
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