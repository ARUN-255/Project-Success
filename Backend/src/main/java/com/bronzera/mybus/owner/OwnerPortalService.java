package com.bronzera.mybus.owner;


import org.springframework.dao.DataIntegrityViolationException;
import com.bronzera.mybus.admin.Admin;
import com.bronzera.mybus.admin.AdminRepository;
import com.bronzera.mybus.audit.AdminAuditLogService;
import com.bronzera.mybus.college.College;
import com.bronzera.mybus.college.CollegeRepository;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class OwnerPortalService {

    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbcTemplate;
    private final OwnerInviteCodeRepository inviteCodeRepository;
    private final AdminAccessRequestRepository accessRequestRepository;
    private final CollegeRepository collegeRepository;
    private final AdminRepository adminRepository;
    private final PasswordEncoder passwordEncoder;
    private final AdminAuditLogService auditLogService;
    private final Clock clock;

    public OwnerPortalService(
            JdbcTemplate jdbcTemplate,
            OwnerInviteCodeRepository inviteCodeRepository,
            AdminAccessRequestRepository accessRequestRepository,
            CollegeRepository collegeRepository,
            AdminRepository adminRepository,
            PasswordEncoder passwordEncoder,
            AdminAuditLogService auditLogService,
            Clock clock
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.inviteCodeRepository = inviteCodeRepository;
        this.accessRequestRepository = accessRequestRepository;
        this.collegeRepository = collegeRepository;
        this.adminRepository = adminRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditLogService = auditLogService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public OwnerDashboardResponse getDashboard() {
        List<CollegeBreakdown> colleges = jdbcTemplate.query(
                """
                SELECT c.id,
                       c.name,
                       c.email_domain,
                       c.timezone,
                       c.active,
                       (SELECT COUNT(*) FROM bus b WHERE b.college_id = c.id AND b.active = TRUE) AS active_buses,
                       (SELECT COUNT(*) FROM driver d WHERE d.college_id = c.id AND d.active = TRUE) AS active_drivers,
                       (SELECT COUNT(*) FROM student s WHERE s.college_id = c.id AND s.active = TRUE) AS active_students
                FROM college c
                ORDER BY c.name ASC
                """,
                (rs, rowNum) -> new CollegeBreakdown(
                        rs.getLong("id"),
                        rs.getString("name"),
                        rs.getString("email_domain"),
                        rs.getString("timezone"),
                        rs.getBoolean("active"),
                        rs.getLong("active_buses"),
                        rs.getLong("active_drivers"),
                        rs.getLong("active_students")
                )
        );

        long activeColleges = colleges.stream().filter(CollegeBreakdown::active).count();
        long totalBuses = colleges.stream().mapToLong(CollegeBreakdown::activeBuses).sum();
        long totalDrivers = colleges.stream().mapToLong(CollegeBreakdown::activeDrivers).sum();
        long totalStudents = colleges.stream().mapToLong(CollegeBreakdown::activeStudents).sum();

        return new OwnerDashboardResponse(
                colleges.size(),
                activeColleges,
                totalBuses,
                totalDrivers,
                totalStudents,
                colleges
        );
    }

    @Transactional(readOnly = true)
    public List<InviteCodeResponse> listInviteCodes() {
        return inviteCodeRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(InviteCodeResponse::from)
                .toList();
    }

    @Transactional
    public InviteCodeResponse generateInviteCode(Long ownerAdminId, int expiresInDays) {
        int days = Math.min(Math.max(1, expiresInDays), 90);
        String code;
        do {
            StringBuilder sb = new StringBuilder(6);
            for (int i = 0; i < 6; i++) {
                sb.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
            }
            code = sb.toString();
        } while (inviteCodeRepository.existsByCode(code));

        OffsetDateTime expiresAt = OffsetDateTime.now(clock).plusDays(days);
        OwnerInviteCode saved;
        try {
            saved = inviteCodeRepository.saveAndFlush(new OwnerInviteCode(code, ownerAdminId, expiresAt));
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Invite code conflict. Please try again");
        }
        auditLogService.record(ownerAdminId, "INVITE_CODE_CREATED", "INVITE_CODE", saved.getId(), null,
                "Generated 6-character admin invite code (expires in " + days + " day(s))");
        return InviteCodeResponse.from(saved);
    }

    @Transactional
    public AccessRequestResponse submitAccessRequest(Long collegeId, String email, String name, String password, String inviteCode) {
        String cleanEmail = email.trim().toLowerCase();
        String cleanCode = inviteCode.trim().toUpperCase();
        if (cleanCode.length() != 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invite code must be 6 characters");
        }
        if (password == null || password.length() < 8) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must be at least 8 characters");
        }

        OwnerInviteCode codeRow = inviteCodeRepository.findByCode(cleanCode)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid invite code"));
        OffsetDateTime now = OffsetDateTime.now(clock);
        if (codeRow.getUsedAt() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invite code has already been used");
        }
        if (codeRow.getExpiresAt().isBefore(now)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invite code has expired");
        }

        if (adminRepository.existsByEmailIgnoreCase(cleanEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An admin account with this email already exists");
        }
        if (accessRequestRepository.existsByEmailIgnoreCaseAndStatus(cleanEmail, AdminAccessRequest.Status.PENDING)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A pending request already exists for this email");
        }

        College college = collegeRepository.findById(collegeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "College not found"));

        int consumed = jdbcTemplate.update(
                "UPDATE owner_invite_code SET used_at = ? WHERE code = ? AND used_at IS NULL AND expires_at >= ?",
                java.sql.Timestamp.from(now.toInstant()),
                cleanCode,
                java.sql.Timestamp.from(now.toInstant())
        );
        if (consumed != 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invite code has already been used");
        }

        AdminAccessRequest req = new AdminAccessRequest();
        req.setCollege(college);
        req.setEmail(cleanEmail);
        req.setName(name.trim());
        req.setPasswordHash(passwordEncoder.encode(password));
        req.setInviteCode(cleanCode);
        req.setStatus(AdminAccessRequest.Status.PENDING);

        return AccessRequestResponse.from(accessRequestRepository.save(req));
    }

    @Transactional(readOnly = true)
    public List<AccessRequestResponse> listAccessRequests(String status) {
        List<AdminAccessRequest> rows;
        if (status == null || status.isBlank()) {
            rows = accessRequestRepository.findAllByOrderByCreatedAtDesc();
        } else {
            AdminAccessRequest.Status parsed = AdminAccessRequest.Status.valueOf(status.trim().toUpperCase());
            rows = accessRequestRepository.findByStatusOrderByCreatedAtDesc(parsed);
        }
        return rows.stream().map(AccessRequestResponse::from).toList();
    }

    @Transactional
    public AccessRequestResponse approveRequest(Long id, Long ownerAdminId) {
        AdminAccessRequest req = accessRequestRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Access request not found"));
        if (req.getStatus() != AdminAccessRequest.Status.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Request has already been reviewed");
        }
        if (adminRepository.existsByEmailIgnoreCase(req.getEmail())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Admin email already exists");
        }

        Admin admin = new Admin();
        admin.setCollege(req.getCollege());
        admin.setEmail(req.getEmail());
        admin.setPasswordHash(req.getPasswordHash());
        admin.setOwner(false);
        admin.setActive(true);
        Admin created;
        try {
            created = adminRepository.saveAndFlush(admin);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An admin account with this email already exists");
        }

        req.setStatus(AdminAccessRequest.Status.APPROVED);
        req.setReviewedByAdminId(ownerAdminId);
        req.setReviewedAt(OffsetDateTime.now(clock));
        AdminAccessRequest saved = accessRequestRepository.save(req);

        auditLogService.record(ownerAdminId, "ACCESS_REQUEST_APPROVED", "ADMIN", created.getId(),
                req.getCollege().getId(), "Approved admin access request " + saved.getId());
        return AccessRequestResponse.from(saved);
    }

    @Transactional
    public AccessRequestResponse denyRequest(Long id, Long ownerAdminId) {
        AdminAccessRequest req = accessRequestRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Access request not found"));
        if (req.getStatus() != AdminAccessRequest.Status.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Request has already been reviewed");
        }
        req.setStatus(AdminAccessRequest.Status.DENIED);
        req.setReviewedByAdminId(ownerAdminId);
        req.setReviewedAt(OffsetDateTime.now(clock));
        AdminAccessRequest saved = accessRequestRepository.save(req);

        auditLogService.record(ownerAdminId, "ACCESS_REQUEST_DENIED", "ACCESS_REQUEST", saved.getId(),
                req.getCollege().getId(), "Denied admin access request " + saved.getId());
        return AccessRequestResponse.from(saved);
    }

    public record CollegeBreakdown(
            Long collegeId,
            String name,
            String emailDomain,
            String timezone,
            boolean active,
            long activeBuses,
            long activeDrivers,
            long activeStudents
    ) {}

    public record OwnerDashboardResponse(
            long totalColleges,
            long activeColleges,
            long totalActiveBuses,
            long totalActiveDrivers,
            long totalActiveStudents,
            List<CollegeBreakdown> colleges
    ) {}

    public record InviteCodeResponse(
            Long id,
            String code,
            OffsetDateTime expiresAt,
            OffsetDateTime usedAt,
            OffsetDateTime createdAt
    ) {
        public static InviteCodeResponse from(OwnerInviteCode c) {
            return new InviteCodeResponse(c.getId(), c.getCode(), c.getExpiresAt(), c.getUsedAt(), c.getCreatedAt());
        }
    }

    public record AccessRequestResponse(
            Long id,
            Long collegeId,
            String collegeName,
            String email,
            String name,
            String inviteCode,
            String status,
            OffsetDateTime createdAt,
            OffsetDateTime reviewedAt
    ) {
        public static AccessRequestResponse from(AdminAccessRequest r) {
            return new AccessRequestResponse(
                    r.getId(),
                    r.getCollege().getId(),
                    r.getCollege().getName(),
                    r.getEmail(),
                    r.getName(),
                    r.getInviteCode(),
                    r.getStatus().name(),
                    r.getCreatedAt(),
                    r.getReviewedAt()
            );
        }
    }
}
