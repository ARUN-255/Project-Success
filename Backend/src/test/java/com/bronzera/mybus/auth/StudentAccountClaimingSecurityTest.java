package com.bronzera.mybus.auth;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

class StudentAccountClaimingSecurityTest extends IntegrationTestBase {

    @Autowired
    private AuthService authService;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private void insertOtp(String email, String code) {
        jdbc.update(
                "INSERT INTO email_otp (email, code_hash, expires_at) VALUES (?, ?, ?)",
                email.toLowerCase(),
                passwordEncoder.encode(code),
                Timestamp.from(Instant.now().plus(10, ChronoUnit.MINUTES))
        );
    }

    @Test
    void preAssignedEmailCanOnlyBeClaimedByExactEmail() {
        Long collegeId = testData.createCollege("Claim College", "claim.edu");
        Long studentId = testData.createStudent(collegeId, "REG-CLM-1", false);
        jdbc.update("UPDATE student SET college_email = ? WHERE id = ?", "official@claim.edu", studentId);

        String lookupToken = jwtService.generateLookupToken(studentId);
        insertOtp("attacker@claim.edu", "123456");
        insertOtp("official@claim.edu", "654321");

        ResponseStatusException sendEx = assertThrows(ResponseStatusException.class,
                () -> authService.sendStudentOtp(lookupToken, "attacker@claim.edu"));
        assertEquals(409, sendEx.getStatusCode().value());

        ResponseStatusException otpEx = assertThrows(ResponseStatusException.class,
                () -> authService.verifyStudentOtp(lookupToken, "attacker@claim.edu", "123456"));
        assertEquals(409, otpEx.getStatusCode().value());

        when(googleTokenVerifier.verify(anyString()))
                .thenReturn(new GoogleTokenVerifier.GoogleTokenInfo("attacker@claim.edu", "true", "test-aud"));
        ResponseStatusException googleEx = assertThrows(ResponseStatusException.class,
                () -> authService.verifyStudentGoogle(lookupToken, "fake-token"));
        assertEquals(409, googleEx.getStatusCode().value());

        AuthService.StudentLoginResponse ok = authService.verifyStudentOtp(lookupToken, "official@claim.edu", "654321");
        assertEquals("official@claim.edu", ok.email());
    }

    @Test
    void legacyUnboundStudentCannotSelfBindViaOtpOrGoogle() {
        Long collegeId = testData.createCollege("Legacy College", "legacy.edu");
        Long studentId = testData.createStudent(collegeId, "REG-LEG-NULL", false);

        String lookupToken = jwtService.generateLookupToken(studentId);
        insertOtp("any@legacy.edu", "111111");

        ResponseStatusException sendEx = assertThrows(ResponseStatusException.class,
                () -> authService.sendStudentOtp(lookupToken, "any@legacy.edu"));
        assertEquals(409, sendEx.getStatusCode().value());

        ResponseStatusException otpEx = assertThrows(ResponseStatusException.class,
                () -> authService.verifyStudentOtp(lookupToken, "any@legacy.edu", "111111"));
        assertEquals(409, otpEx.getStatusCode().value());

        when(googleTokenVerifier.verify(anyString()))
                .thenReturn(new GoogleTokenVerifier.GoogleTokenInfo("any@legacy.edu", "true", "test-aud"));
        ResponseStatusException googleEx = assertThrows(ResponseStatusException.class,
                () -> authService.verifyStudentGoogle(lookupToken, "fake-token"));
        assertEquals(409, googleEx.getStatusCode().value());
    }

    @Test
    void verificationAttemptsAreCappedPerStudentIdAcrossDifferentEmails() {
        Long collegeId = testData.createCollege("Cap College", "cap.edu");
        Long studentId = testData.createStudent(collegeId, "REG-CAP-1", false);
        jdbc.update("UPDATE student SET college_email = ? WHERE id = ?", "cap@cap.edu", studentId);
        String lookupToken = jwtService.generateLookupToken(studentId);

        for (int i = 0; i < 10; i++) {
            String email = "guess" + i + "@cap.edu";
            insertOtp(email, "000000");
            ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                    () -> authService.verifyStudentOtp(lookupToken, email, "999999"));
            assertEquals(409, ex.getStatusCode().value());
        }

        insertOtp("cap@cap.edu", "123456");
        ResponseStatusException limitEx = assertThrows(ResponseStatusException.class,
                () -> authService.verifyStudentOtp(lookupToken, "cap@cap.edu", "123456"));
        assertEquals(429, limitEx.getStatusCode().value());
    }
}
