package com.bronzera.mybus.admin;

import com.bronzera.mybus.auth.TokenVersionService;
import com.bronzera.mybus.college.College;
import com.bronzera.mybus.college.CollegeRepository;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class AdminService{

    private final AdminRepository adminRepository;
    private final CollegeRepository collegeRepository;
    private final PasswordEncoder passwordEncoder;
    private final TokenVersionService tokenVersionService;
    private final Clock clock;

    public AdminService(
        AdminRepository adminRepository,
        CollegeRepository collegeRepository,
        PasswordEncoder passwordEncoder,
        TokenVersionService tokenVersionService,
        Clock clock
    ){
        this.adminRepository = adminRepository;
        this.collegeRepository = collegeRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenVersionService = tokenVersionService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AdminResponse> listAdmins(Long collegeId){
        List<Admin> admins = (collegeId != null)
        ? adminRepository.findByCollegeId(collegeId)
        : adminRepository.findAll();
        return admins.stream().map(AdminResponse::from).toList();
    }

    @Transactional
    public AdminResponse createAdmin(Long collegeId, String email, String password, boolean owner) {
        if (!owner && collegeId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "collegeId is required for non-owner admins");
        }
        String cleanEmail = email.trim().toLowerCase();
        if (adminRepository.existsByEmailIgnoreCase(cleanEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Admin email already exists");
        }
        College college = null;
        if (collegeId != null) {
            college = collegeRepository.findById(collegeId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "College not found"));
        }

        Admin admin = new Admin();
        admin.setCollege(college);
        admin.setEmail(cleanEmail);
        admin.setPasswordHash(passwordEncoder.encode(password));
        admin.setOwner(owner);
        return AdminResponse.from(adminRepository.save(admin));
    }

    @Transactional
    public AdminResponse setActive(Long id, boolean active) {
        Admin admin = adminRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin not found"));
        admin.setActive(active);
        int newVer = admin.bumpTokenVersion();
        Admin saved = adminRepository.save(admin);
        tokenVersionService.updateCache("ADMIN", saved.getId(), newVer);
        return AdminResponse.from(saved);
    }


    @Transactional(noRollbackFor = ResponseStatusException.class)
    public AdminResponse resetPassword(Long id, String newPassword, String currentPassword, boolean selfReset) {
        if (newPassword == null || newPassword.length() < 8) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must be at least 8 characters");
        }
        Admin admin = adminRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin not found"));

        if (selfReset) {
            if (admin.getLockedUntil() != null && admin.getLockedUntil().isAfter(OffsetDateTime.now(clock))) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Account locked. Try again later");
            }
            if (currentPassword == null || currentPassword.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is required");
            }
            if (!passwordEncoder.matches(currentPassword, admin.getPasswordHash())) {
                int attempts = admin.getFailedAttempts() + 1;
                admin.setFailedAttempts(attempts);
                if (attempts >= 5) {
                    admin.setLockedUntil(OffsetDateTime.now(clock).plusMinutes(15));
                }
                adminRepository.save(admin);
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect");
            }
        }

        admin.setPasswordHash(passwordEncoder.encode(newPassword));
        admin.setFailedAttempts(0);
        admin.setLockedUntil(null);
        int newVer = admin.bumpTokenVersion();
        Admin saved = adminRepository.save(admin);
        tokenVersionService.updateCache("ADMIN", saved.getId(), newVer);
        return AdminResponse.from(saved);
    }

    @Transactional
    public AdminResponse requestOwnerAccess(Long id) {
        Admin admin = adminRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Admin not found"));
        admin.setOwnerAccessRequested(true);
        return AdminResponse.from(adminRepository.save(admin));
    }

    public record AdminResponse(
        Long id,
        Long collegeId,
        String email,
        boolean owner,
        boolean ownerAccessRequested,
        boolean active
    ) {
        public static AdminResponse from(Admin a) {
            return new AdminResponse(
                a.getId(),
                a.getCollege() != null ? a.getCollege().getId() : null,
                a.getEmail(),
                a.isOwner(),
                a.isOwnerAccessRequested(),
                a.isActive()
            );
        }
    }
}
