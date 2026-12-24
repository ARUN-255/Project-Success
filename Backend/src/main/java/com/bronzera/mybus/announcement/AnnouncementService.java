package com.bronzera.mybus.announcement;


import com.bronzera.mybus.config.RedisRateLimits;
import com.bronzera.mybus.admin.Admin;
import com.bronzera.mybus.admin.AdminRepository;
import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.college.College;
import com.bronzera.mybus.college.CollegeRepository;
import com.bronzera.mybus.push.PushNotificationService;
import com.bronzera.mybus.route.Route;
import com.bronzera.mybus.route.RouteRepository;
import com.bronzera.mybus.student.Student;
import com.bronzera.mybus.student.StudentRepository;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.regex.Pattern;

@Service
public class AnnouncementService {

    private static final Logger log = LoggerFactory.getLogger(AnnouncementService.class);

    public static final int MAX_TITLE_LENGTH = 80;
    public static final int MAX_BODY_LENGTH = 500;
    public static final int MAX_STUDENT_RESULTS = 30;
    public static final int RATE_LIMIT_PER_HOUR = 5;
    public static final Duration MIN_EXPIRY = Duration.ofHours(1);
    public static final Duration MAX_EXPIRY = Duration.ofDays(30);
    public static final Duration DEFAULT_EXPIRY = Duration.ofDays(7);

    private static final Pattern HTML_TAG_PATTERN = Pattern.compile("<\\s*/?\\s*[a-zA-Z][^>]*>");

    private final AnnouncementRepository announcementRepository;
    private final CollegeRepository collegeRepository;
    private final RouteRepository routeRepository;
    private final AdminRepository adminRepository;
    private final StudentRepository studentRepository;
    private final PushNotificationService pushNotificationService;
    private final StringRedisTemplate redisTemplate;
    private final EntityManager entityManager;
    private final Clock clock;

    public AnnouncementService(
            AnnouncementRepository announcementRepository,
            CollegeRepository collegeRepository,
            RouteRepository routeRepository,
            AdminRepository adminRepository,
            StudentRepository studentRepository,
            PushNotificationService pushNotificationService,
            StringRedisTemplate redisTemplate,
            EntityManager entityManager,
            Clock clock
    ) {
        this.announcementRepository = announcementRepository;
        this.collegeRepository = collegeRepository;
        this.routeRepository = routeRepository;
        this.adminRepository = adminRepository;
        this.studentRepository = studentRepository;
        this.pushNotificationService = pushNotificationService;
        this.redisTemplate = redisTemplate;
        this.entityManager = entityManager;
        this.clock = clock;
    }

    @Transactional
    public AdminAnnouncementResponse create(CreateInput input, AuthUser user) {
        enforceRateLimit(user.id());

        Long collegeId = user.resolveCollege(input.collegeId());
        College college = collegeRepository.findById(collegeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "College not found"));

        Admin admin = adminRepository.findById(user.id())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Admin not found"));

        Route route = null;
        if (input.routeId() != null) {
            route = routeRepository.findById(input.routeId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
            if (!route.getBus().getCollege().getId().equals(collegeId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Route does not belong to your college");
            }
        }

        String title = validatePlainText("Title", input.title(), MAX_TITLE_LENGTH, true);
        String body = validatePlainText("Message", input.body(), MAX_BODY_LENGTH, true);
        String titleTa = validatePlainText("Tamil title", input.titleTa(), MAX_TITLE_LENGTH, false);
        String bodyTa = validatePlainText("Tamil message", input.bodyTa(), MAX_BODY_LENGTH, false);

        Announcement.Severity severity = input.severity() != null
                ? input.severity()
                : Announcement.Severity.INFO;

        OffsetDateTime now = OffsetDateTime.now(clock);
        OffsetDateTime expiresAt = input.expiresAt() != null ? input.expiresAt() : now.plus(DEFAULT_EXPIRY);
        if (expiresAt.isBefore(now.plus(MIN_EXPIRY))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Expiry must be at least 1 hour from now");
        }
        if (expiresAt.isAfter(now.plus(MAX_EXPIRY))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Expiry cannot exceed 30 days from now");
        }

        Announcement announcement = new Announcement();
        announcement.setCollege(college);
        announcement.setRoute(route);
        announcement.setTitle(title);
        announcement.setBody(body);
        announcement.setTitleTa(titleTa);
        announcement.setBodyTa(bodyTa);
        announcement.setSeverity(severity);
        announcement.setCreatedBy(admin);
        announcement.setCreatedAt(now);
        announcement.setExpiresAt(expiresAt);

        Announcement saved = announcementRepository.save(announcement);

        pushNotificationService.notifyAnnouncement(
                saved.getId(),
                collegeId,
                route != null ? route.getId() : null,
                saved.getTitle(),
                saved.getBody(),
                saved.getTitleTa(),
                saved.getBodyTa()
        );

        return AdminAnnouncementResponse.from(saved, now);
    }

    @Transactional(readOnly = true)
    public Page<AdminAnnouncementResponse> listForAdmin(AuthUser user, Long collegeId, Long routeId, int page, int size) {
        Long targetCollegeId = user.resolveCollege(collegeId);
        if (routeId != null) {
            Route route = routeRepository.findById(routeId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
            if (!route.getBus().getCollege().getId().equals(targetCollegeId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Route does not belong to your college");
            }
        }
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        OffsetDateTime now = OffsetDateTime.now(clock);
        return announcementRepository
                .findForAdmin(targetCollegeId, routeId, PageRequest.of(safePage, safeSize))
                .map(a -> AdminAnnouncementResponse.from(a, now));
    }

    @Transactional(readOnly = true)
    public long countRecipients(AuthUser user, Long collegeId, Long routeId) {
        Long targetCollegeId = user.resolveCollege(collegeId);
        if (routeId != null) {
            Route route = routeRepository.findById(routeId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
            if (!route.getBus().getCollege().getId().equals(targetCollegeId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Route does not belong to your college");
            }
            Object result = entityManager.createNativeQuery(
                    "SELECT COUNT(DISTINCT s.id) FROM student s " +
                    "JOIN student_route_pref p ON p.student_id = s.id " +
                    "WHERE s.college_id = :cid " +
                    "  AND s.active = TRUE " +
                    "  AND s.notify_announcements = TRUE " +
                    "  AND p.route_id = :rid"
            )
                    .setParameter("cid", targetCollegeId)
                    .setParameter("rid", routeId)
                    .getSingleResult();
            return ((Number) result).longValue();
        }
        Object result = entityManager.createNativeQuery(
                "SELECT COUNT(*) FROM student s " +
                "WHERE s.college_id = :cid " +
                "  AND s.active = TRUE " +
                "  AND s.notify_announcements = TRUE"
        )
                .setParameter("cid", targetCollegeId)
                .getSingleResult();
        return ((Number) result).longValue();
    }

    @Transactional
    public void delete(Long id, AuthUser user) {
        Announcement announcement = announcementRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Announcement not found"));
        if (!user.isOwner() && !announcement.getCollege().getId().equals(user.collegeId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }
        announcementRepository.delete(announcement);
    }

    @Transactional(readOnly = true)
    public List<StudentAnnouncementResponse> listForStudent(Long studentId, String lang) {
        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student not found"));

        @SuppressWarnings("unchecked")
        List<Number> routeIdNums = entityManager.createNativeQuery(
                "SELECT DISTINCT route_id FROM student_route_pref WHERE student_id = :sid"
        )
                .setParameter("sid", studentId)
                .getResultList();
        List<Long> routeIds = routeIdNums.stream().map(Number::longValue).toList();

        OffsetDateTime now = OffsetDateTime.now(clock);
        PageRequest limit = PageRequest.of(0, MAX_STUDENT_RESULTS);
        List<Announcement> announcements = routeIds.isEmpty()
                ? announcementRepository.findActiveCollegeWide(student.getCollege().getId(), now, limit)
                : announcementRepository.findActiveForStudentWithRoutes(
                        student.getCollege().getId(), now, routeIds, limit
                );

        boolean preferTamil = "ta".equalsIgnoreCase(lang != null ? lang.trim() : "");
        return announcements.stream()
                .map(a -> StudentAnnouncementResponse.from(a, preferTamil))
                .toList();
    }

    private String validatePlainText(String field, String raw, int maxLen, boolean required) {
        if (raw == null || raw.isBlank()) {
            if (required) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, field + " is required");
            }
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.length() > maxLen) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    field + " must be at most " + maxLen + " characters");
        }
        if (HTML_TAG_PATTERN.matcher(trimmed).find()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    field + " must be plain text without HTML");
        }
        return trimmed;
    }

    private void enforceRateLimit(Long adminId) {
        String key = "announcement:rate:" + adminId;
        try {
            Long count = RedisRateLimits.incrementWithExpiry(redisTemplate, key, Duration.ofHours(1));
            if (count != null && count > RATE_LIMIT_PER_HOUR) {
                throw new ResponseStatusException(
                        HttpStatus.TOO_MANY_REQUESTS,
                        "Too many announcements. Limit is " + RATE_LIMIT_PER_HOUR + " per hour."
                );
            }
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during announcement rate-limit check (failing closed): {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service temporarily unavailable. Try again shortly");
        }
    }

    public record CreateInput(
            Long collegeId,
            Long routeId,
            String title,
            String body,
            String titleTa,
            String bodyTa,
            Announcement.Severity severity,
            OffsetDateTime expiresAt
    ) {}

    public record AdminAnnouncementResponse(
            Long id,
            Long routeId,
            String routeName,
            String title,
            String body,
            String titleTa,
            String bodyTa,
            Announcement.Severity severity,
            String createdByEmail,
            OffsetDateTime createdAt,
            OffsetDateTime expiresAt,
            boolean expired
    ) {
        public static AdminAnnouncementResponse from(Announcement a, OffsetDateTime now) {
            Route route = a.getRoute();
            Admin creator = a.getCreatedBy();
            return new AdminAnnouncementResponse(
                    a.getId(),
                    route != null ? route.getId() : null,
                    route != null ? route.getName() : null,
                    a.getTitle(),
                    a.getBody(),
                    a.getTitleTa(),
                    a.getBodyTa(),
                    a.getSeverity(),
                    creator != null ? creator.getEmail() : null,
                    a.getCreatedAt(),
                    a.getExpiresAt(),
                    !a.getExpiresAt().isAfter(now)
            );
        }
    }

    public record StudentAnnouncementResponse(
            Long id,
            Long routeId,
            String routeName,
            String title,
            String body,
            Announcement.Severity severity,
            OffsetDateTime createdAt,
            OffsetDateTime expiresAt
    ) {
        public static StudentAnnouncementResponse from(Announcement a, boolean preferTamil) {
            String title = (preferTamil && a.getTitleTa() != null && !a.getTitleTa().isBlank())
                    ? a.getTitleTa()
                    : a.getTitle();
            String body = (preferTamil && a.getBodyTa() != null && !a.getBodyTa().isBlank())
                    ? a.getBodyTa()
                    : a.getBody();
            Route route = a.getRoute();
            return new StudentAnnouncementResponse(
                    a.getId(),
                    route != null ? route.getId() : null,
                    route != null ? route.getName() : null,
                    title,
                    body,
                    a.getSeverity(),
                    a.getCreatedAt(),
                    a.getExpiresAt()
            );
        }
    }

    @Transactional(readOnly = true)
    public Long resolveCollegeId(Long id) {
        return announcementRepository.findById(id)
                .map(a -> a.getCollege().getId())
                .orElse(null);
    }
}
