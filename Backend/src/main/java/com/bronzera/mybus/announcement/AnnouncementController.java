package com.bronzera.mybus.announcement;

import com.bronzera.mybus.audit.AdminAuditLogService;
import com.bronzera.mybus.auth.AuthUser;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;

@RestController
public class AnnouncementController {

    private final AnnouncementService announcementService;
    private final AdminAuditLogService auditLogService;

    public AnnouncementController(AnnouncementService announcementService, AdminAuditLogService auditLogService) {
        this.announcementService = announcementService;
        this.auditLogService = auditLogService;
    }

    @PostMapping("/api/v1/announcements")
    public ResponseEntity<AnnouncementService.AdminAnnouncementResponse> create(
            @AuthenticationPrincipal AuthUser user,
            @RequestBody CreateAnnouncementRequest request
    ) {
        AnnouncementService.AdminAnnouncementResponse created = announcementService.create(
                new AnnouncementService.CreateInput(
                        request.collegeId(),
                        request.routeId(),
                        request.title(),
                        request.body(),
                        request.titleTa(),
                        request.bodyTa(),
                        request.severity(),
                        request.expiresAt()
                ),
                user
        );
        auditLogService.record(user.id(), "ANNOUNCEMENT_CREATED", "ANNOUNCEMENT", created.id(), user.resolveCollege(request.collegeId()), "Created announcement " + created.title());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/api/v1/announcements")
    public Page<AnnouncementService.AdminAnnouncementResponse> listForAdmin(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) Long collegeId,
            @RequestParam(required = false) Long routeId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return announcementService.listForAdmin(user, collegeId, routeId, page, size);
    }

    @GetMapping("/api/v1/announcements/recipient-count")
    public RecipientCountResponse recipientCount(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) Long collegeId,
            @RequestParam(required = false) Long routeId
    ) {
        return new RecipientCountResponse(announcementService.countRecipients(user, collegeId, routeId));
    }

    @DeleteMapping("/api/v1/announcements/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthUser user
    ) {
        Long announcementCollegeId = announcementService.resolveCollegeId(id);
        announcementService.delete(id, user);
        auditLogService.record(user.id(), "ANNOUNCEMENT_DELETED", "ANNOUNCEMENT", id, announcementCollegeId, "Deleted announcement " + id);
    }

    @GetMapping("/api/v1/me/announcements")
    public List<AnnouncementService.StudentAnnouncementResponse> listForStudent(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(defaultValue = "en") String lang
    ) {
        return announcementService.listForStudent(user.id(), lang);
    }

    public record CreateAnnouncementRequest(
            Long collegeId,
            Long routeId,
            String title,
            String body,
            String titleTa,
            String bodyTa,
            Announcement.Severity severity,
            OffsetDateTime expiresAt
    ) {}

    public record RecipientCountResponse(long count) {}
}
