package com.bronzera.mybus.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.function.Supplier;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;
    private final LoginRateLimiter rateLimiter;

    public AuthController(AuthService authService, LoginRateLimiter rateLimiter) {
        this.authService = authService;
        this.rateLimiter = rateLimiter;
    }

    @PostMapping("/driver/login")
    public AuthService.DriverLoginResponse driverLogin(
            @Valid @RequestBody DriverLoginRequest request,
            HttpServletRequest httpRequest
    ) {
        return limitFailures(httpRequest, request.loginId(),
                () -> authService.driverLogin(request.loginId(), request.password(), request.deviceId()));
    }

    @PostMapping("/driver/send-otp")
    public void sendDriverOtp(
            @Valid @RequestBody DriverSendOtpRequest request,
            HttpServletRequest httpRequest
    ) {
        limitAlways(httpRequest, request.email(), () -> authService.sendDriverOtp(request.email()));
    }

    @PostMapping("/driver/verify-otp")
    public AuthService.DriverLoginResponse verifyDriverOtp(
            @Valid @RequestBody DriverVerifyOtpRequest request,
            HttpServletRequest httpRequest
    ) {
        return limitFailures(httpRequest, request.email(),
                () -> authService.verifyDriverOtp(request.email(), request.code(), request.deviceId()));
    }

    @PostMapping("/driver/google")
    public AuthService.DriverLoginResponse driverGoogleLogin(
            @Valid @RequestBody DriverGoogleLoginRequest request,
            HttpServletRequest httpRequest
    ) {
        return limitFailures(httpRequest, null,
                () -> authService.verifyDriverGoogle(request.idToken(), request.deviceId()));
    }

    @PostMapping("/driver/change-password")
    public void driverChangePassword(
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody DriverChangePasswordRequest request
    ) {
        authService.driverChangePassword(
                user.id(),
                request.dob(),
                request.oldPassword(),
                request.newPassword()
        );
    }

    @PostMapping("/admin/login")
    public AuthService.AdminLoginResponse adminLogin(
            @Valid @RequestBody AdminLoginRequest request,
            HttpServletRequest httpRequest
    ) {
        return limitFailures(httpRequest, request.email(),
                () -> authService.adminLogin(request.email(), request.password()));
    }

    @PostMapping("/student/lookup")
    public AuthService.StudentPreviewResponse StudentLookup(
            @Valid @RequestBody StudentLookupRequest request,
            HttpServletRequest httpRequest
    ) {
        return limitFailures(httpRequest, request.regNo(),
                () -> authService.studentLookup(request.collegeId(), request.regNo(), request.dob()));
    }

    @PostMapping("/student/send-otp")
    public void sendStudentOtp(
            @Valid @RequestBody SendOtpRequest request,
            HttpServletRequest httpRequest
    ) {
        limitAlways(httpRequest, request.email(), () -> authService.sendStudentOtp(request.lookupToken(), request.email()));
    }

    @PostMapping("/student/verify-otp")
    public AuthService.StudentLoginResponse verifyStudentOtp(
            @Valid @RequestBody VerifyOtpRequest request,
            HttpServletRequest httpRequest
    ) {
        return limitFailures(httpRequest, request.email(),
                () -> authService.verifyStudentOtp(request.lookupToken(), request.email(), request.code()));
    }

    @PostMapping("/student/google")
    public AuthService.StudentLoginResponse studentGoogleLogin(
            @Valid @RequestBody GoogleLoginRequest request,
            HttpServletRequest httpRequest
    ) {
        return limitFailures(httpRequest, null,
                () -> authService.verifyStudentGoogle(request.lookupToken(), request.idToken()));
    }

    private <T> T limitFailures(HttpServletRequest req, String identifier, Supplier<T> action) {
        // Tomcat RemoteIpValve (server.forward-headers-strategy=native) resolves getRemoteAddr() from Caddy's X-Forwarded-For for internal proxies only
        String ip = req.getRemoteAddr();
        rateLimiter.checkAllowed(LoginRateLimiter.Scope.LOGIN, ip, identifier);
        try {
            return action.get();
        } catch (RuntimeException ex) {
            rateLimiter.recordAttempt(LoginRateLimiter.Scope.LOGIN, ip, identifier);
            throw ex;
        }
    }

    private void limitAlways(HttpServletRequest req, String identifier, Runnable action) {
        // Tomcat RemoteIpValve (server.forward-headers-strategy=native) resolves getRemoteAddr() from Caddy's X-Forwarded-For for internal proxies only
        String ip = req.getRemoteAddr();
        rateLimiter.checkAllowed(LoginRateLimiter.Scope.OTP, ip, identifier);
        rateLimiter.recordAttempt(LoginRateLimiter.Scope.OTP, ip, identifier);
        action.run();
    }

    public record DriverLoginRequest(
            @NotBlank @Size(max = 50) String loginId,
            @NotBlank @Size(max = 200) String password,
            @NotBlank @Size(max = 200) String deviceId
    ) {}

    public record DriverSendOtpRequest(
            @NotBlank @Email @Size(max = 200) String email
    ) {}

    public record DriverVerifyOtpRequest(
            @NotBlank @Email @Size(max = 200) String email,
            @NotBlank @Size(max = 10) String code,
            @Size(max = 200) String deviceId
    ) {}

    public record DriverGoogleLoginRequest(
            @NotBlank String idToken,
            @Size(max = 200) String deviceId
    ) {}

    public record DriverChangePasswordRequest(
            @NotNull LocalDate dob,
            @NotBlank @Size(max = 100) String oldPassword,
            @NotBlank @Size(min = 8, max = 100) String newPassword
    ) {}

    public record AdminLoginRequest(
            @NotBlank @Email @Size(max = 200) String email,
            @NotBlank @Size(max = 100) String password
    ) {}

    public record StudentLookupRequest(
            @NotNull Long collegeId,
            @NotBlank @Size(max = 50) String regNo,
            @NotNull LocalDate dob
    ) {}

    public record SendOtpRequest(
            @NotBlank String lookupToken,
            @NotBlank @Email @Size(max = 200) String email
    ) {}

    public record VerifyOtpRequest(
            @NotBlank String lookupToken,
            @NotBlank @Email @Size(max = 200) String email,
            @NotBlank @Size(max = 10) String code
    ) {}

    public record GoogleLoginRequest(
            @NotBlank String lookupToken,
            @NotBlank String idToken
    ) {}
}
