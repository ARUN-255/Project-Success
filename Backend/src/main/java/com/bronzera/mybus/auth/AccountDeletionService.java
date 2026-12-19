package com.bronzera.mybus.auth;

import com.bronzera.mybus.driver.Driver;
import com.bronzera.mybus.driver.DriverRepository;
import com.bronzera.mybus.driver.DriverService;
import com.bronzera.mybus.student.Student;
import com.bronzera.mybus.student.StudentRepository;
import com.bronzera.mybus.student.StudentService;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.OffsetDateTime;

@Service
public class AccountDeletionService {

    private static final Logger log = LoggerFactory.getLogger(AccountDeletionService.class);

    private final StudentRepository studentRepository;
    private final DriverRepository driverRepository;
    private final StudentService studentService;
    private final DriverService driverService;
    private final GoogleTokenVerifier googleTokenVerifier;
    private final AuthService authService;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final int graceDays;

    public AccountDeletionService(
            StudentRepository studentRepository,
            DriverRepository driverRepository,
            StudentService studentService,
            DriverService driverService,
            GoogleTokenVerifier googleTokenVerifier,
            AuthService authService,
            PasswordEncoder passwordEncoder,
            Clock clock,
            @Value("${app.account-deletion.grace-days:0}") int graceDays
    ) {
        this.studentRepository = studentRepository;
        this.driverRepository = driverRepository;
        this.studentService = studentService;
        this.driverService = driverService;
        this.googleTokenVerifier = googleTokenVerifier;
        this.authService = authService;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.graceDays = Math.max(0, graceDays);
    }

    @Transactional
    public DeleteAccountResponse deleteOwnAccount(AuthUser user, DeleteAccountRequest request) {
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized");
        }
        DeleteAccountRequest req = request != null ? request : new DeleteAccountRequest(null, null, null);
        OffsetDateTime now = OffsetDateTime.now(clock);

        if ("STUDENT".equals(user.role())) {
            Student student = studentRepository.findById(user.id())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student not found"));
            if (!student.isActive()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account is already inactive");
            }
            verifyStudentReauth(student, req);
            studentService.anonymizeAndDeactivate(student.getId());
            log.info("[ACCOUNT_DELETION] userId={} role=STUDENT graceDays={} timestamp={}",
                    student.getId(), graceDays, now);
            return new DeleteAccountResponse(true, graceDays, now);
        }

        if ("DRIVER".equals(user.role())) {
            Driver driver = driverRepository.findById(user.id())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Driver not found"));
            if (!driver.isActive()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account is already inactive");
            }
            verifyDriverReauth(driver, req);
            driverService.anonymizeAndDeactivate(driver.getId());
            log.info("[ACCOUNT_DELETION] userId={} role=DRIVER graceDays={} timestamp={}",
                    driver.getId(), graceDays, now);
            return new DeleteAccountResponse(true, graceDays, now);
        }

        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only STUDENT and DRIVER accounts can be deleted here");
    }

    private void verifyStudentReauth(Student student, DeleteAccountRequest req) {
        String email = student.getCollegeEmail();
        if (email == null || email.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No verified email on file for re-authentication");
        }
        if (hasText(req.googleIdToken())) {
            GoogleTokenVerifier.GoogleTokenInfo info = googleTokenVerifier.verify(req.googleIdToken().trim());
            if (!email.equalsIgnoreCase(info.email().trim())) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google account does not match your account");
            }
            return;
        }
        if (hasText(req.otpCode())) {
            authService.verifyOtpForEmail(email, req.otpCode());
            return;
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Re-authentication required (googleIdToken or otpCode)");
    }

    private void verifyDriverReauth(Driver driver, DeleteAccountRequest req) {
        if (hasText(req.password())) {
            if (driver.getPasswordHash() == null || !passwordEncoder.matches(req.password(), driver.getPasswordHash())) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid password");
            }
            return;
        }
        if (hasText(req.googleIdToken())) {
            if (driver.getEmail() == null || driver.getEmail().isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No email on file for Google re-authentication");
            }
            GoogleTokenVerifier.GoogleTokenInfo info = googleTokenVerifier.verify(req.googleIdToken().trim());
            if (!driver.getEmail().equalsIgnoreCase(info.email().trim())) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google account does not match your account");
            }
            return;
        }
        if (hasText(req.otpCode())) {
            if (driver.getEmail() == null || driver.getEmail().isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No email on file for OTP re-authentication");
            }
            authService.verifyOtpForEmail(driver.getEmail(), req.otpCode());
            return;
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Re-authentication required (password, googleIdToken, or otpCode)");
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    public record DeleteAccountRequest(String googleIdToken, String otpCode, String password) {}

    public record DeleteAccountResponse(boolean deleted, int graceDays, OffsetDateTime deletedAt) {}
}
