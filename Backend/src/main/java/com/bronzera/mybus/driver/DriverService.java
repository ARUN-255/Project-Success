package com.bronzera.mybus.driver;

import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.auth.TokenVersionService;
import com.bronzera.mybus.college.College;
import com.bronzera.mybus.college.CollegeRepository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;

@Service
public class DriverService {
    private final DriverRepository driverRepository;
    private final CollegeRepository collegeRepository;
    private final PasswordEncoder passwordEncoder;
    private final TokenVersionService tokenVersionService;

    public DriverService(
            DriverRepository driverRepository,
            CollegeRepository collegeRepository,
            PasswordEncoder passwordEncoder,
            TokenVersionService tokenVersionService
    ) {
        this.driverRepository = driverRepository;
        this.collegeRepository = collegeRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenVersionService = tokenVersionService;
    }

    @Transactional(readOnly = true)
    public Page<DriverResponse> listDrivers(Long collegeId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        return driverRepository.findByCollegeId(
                collegeId, PageRequest.of(safePage, safeSize, Sort.by("id").ascending())
        ).map(DriverResponse::from);
    }

    @Transactional
    public DriverResponse createDriver(
            Long collegeId,
            String email,
            String name,
            String loginId,
            String password,
            LocalDate dob
    ) {
        if (email == null || email.isBlank() || name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "email and name are required");
        }

        String cleanEmail = email.trim().toLowerCase();
        if (driverRepository.existsByEmailIgnoreCase(cleanEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Driver email already exists");
        }

        if (loginId != null && !loginId.isBlank() && driverRepository.existsByLoginIdIgnoreCase(loginId.trim())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Driver ID already exists");
        }

        College college = collegeRepository.findById(collegeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "College not found"));

        Driver driver = new Driver();
        driver.setCollege(college);
        driver.setEmail(cleanEmail);
        driver.setName(name.trim());
        if (loginId != null && !loginId.isBlank()) {
            driver.setLoginId(loginId.trim());
        }
        if (password != null && !password.isBlank()) {
            driver.setPasswordHash(passwordEncoder.encode(password));
        }
        driver.setDob(dob);
        driver.setMustChangePassword(false);
        return DriverResponse.from(driverRepository.save(driver));
    }

    @Transactional
    public DriverResponse resetPassword(Long id, String newPassword, AuthUser user) {
        if (newPassword == null || newPassword.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "newPassword is required");
        }
        Driver driver = driverRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Driver not found"));
        user.assertCollegeAccess(driver.getCollege().getId());

        driver.setPasswordHash(passwordEncoder.encode(newPassword));
        driver.setMustChangePassword(true);
        driver.setFailedAttempts(0);
        driver.setLockedUntil(null);
        int newVer = driver.bumpTokenVersion();
        Driver saved = driverRepository.save(driver);
        tokenVersionService.updateCache("DRIVER", saved.getId(), newVer);
        return DriverResponse.from(saved);
    }

    @Transactional
    public DriverResponse setActive(Long id, boolean active, AuthUser user) {
        Driver driver = driverRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Driver not found"));
        user.assertCollegeAccess(driver.getCollege().getId());
        driver.setActive(active);
        int newVer = driver.bumpTokenVersion();
        Driver saved = driverRepository.save(driver);
        tokenVersionService.updateCache("DRIVER", saved.getId(), newVer);
        return DriverResponse.from(saved);
    }

    @Transactional
    public void anonymizeAndDeactivate(Long driverId) {
        Driver driver = driverRepository.findById(driverId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Driver not found"));
        driver.setLoginId(null);
        driver.setEmail(null);
        driver.setName("Deleted Driver");
        driver.setPasswordHash(null);
        driver.setDob(null);
        driver.setActiveDeviceId(null);
        driver.setMustChangePassword(false);
        driver.setActive(false);
        driver.setFailedAttempts(0);
        driver.setLockedUntil(null);
        int newVer = driver.bumpTokenVersion();
        driverRepository.saveAndFlush(driver);
        tokenVersionService.updateCache("DRIVER", driverId, newVer);
    }

    public record DriverResponse(
            Long id,
            Long collegeId,
            String email,
            String loginId,
            String name,
            boolean mustChangePassword,
            boolean active
    ) {
        public static DriverResponse from(Driver d) {
            return new DriverResponse(
                    d.getId(),
                    d.getCollege().getId(),
                    d.getEmail(),
                    d.getLoginId(),
                    d.getName(),
                    d.isMustChangePassword(),
                    d.isActive()
            );
        }
    }
}