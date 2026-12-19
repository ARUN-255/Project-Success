package com.bronzera.mybus.student;

import com.bronzera.mybus.auth.AccountDeletionService;
import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.push.DeviceToken;
import com.bronzera.mybus.push.PushNotificationService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/me")
public class MeController {

    private final StudentService studentService;
    private final PushNotificationService pushNotificationService;
    private final AccountDeletionService accountDeletionService;

    public MeController(StudentService studentService, PushNotificationService pushNotificationService, AccountDeletionService accountDeletionService) {
        this.studentService = studentService;
        this.pushNotificationService = pushNotificationService;
        this.accountDeletionService = accountDeletionService;
    }

    @GetMapping("/route-pref")
    public List<StudentService.RoutePrefResponse> getMyRoutePref(@AuthenticationPrincipal AuthUser user) {
        return studentService.getRoutePreferences(user.id());
    }

    @PutMapping("/route-pref")
    public ResponseEntity<Void> saveMyRoutePref(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody StudentController.RoutePrefRequest request
    ) {
        studentService.saveRoutePreference(user.id(), request.routeId(), request.stopId(), request.tripType());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/logout-all")
    public ResponseEntity<Void> logoutAll(@AuthenticationPrincipal AuthUser user) {
        studentService.logoutAll(user.id());
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/share-location")
    public StudentService.StudentResponse setMyShareLocation(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam boolean allowed
    ) {
        return studentService.setShareLocationAllowed(user.id(), allowed);
    }

    @PutMapping("/device-token")
    public ResponseEntity<Void> registerDeviceToken(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody DeviceTokenRequest request
    ) {
        pushNotificationService.registerOrRefreshToken(
            user.id(), request.token(), request.platform(), request.appVersion(), request.language()
        );
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/device-token")
    public ResponseEntity<Void> deleteDeviceToken(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody DeleteDeviceTokenRequest request
    ) {
        pushNotificationService.deleteToken(user.id(), request.token());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/notification-prefs")
    public PushNotificationService.NotificationPrefsResponse getNotificationPrefs(
        @AuthenticationPrincipal AuthUser user
    ) {
        return pushNotificationService.getPrefs(user.id());
    }

    @PatchMapping("/notification-prefs")
    public PushNotificationService.NotificationPrefsResponse updateNotificationPrefs(
        @AuthenticationPrincipal AuthUser user,
        @RequestBody PushNotificationService.NotificationPrefsPatch patch
    ) {
        return pushNotificationService.updatePrefs(user.id(), patch);
    }

    @PostMapping("/test-push")
    public ResponseEntity<Void> sendTestPush(@AuthenticationPrincipal AuthUser user) {
        pushNotificationService.sendTestPush(user.id());
        return ResponseEntity.accepted().build();
    }

    @DeleteMapping("/account")
    public AccountDeletionService.DeleteAccountResponse deleteAccount(
        @AuthenticationPrincipal AuthUser user,
        @RequestBody(required = false) AccountDeletionService.DeleteAccountRequest request
    ) {
        return accountDeletionService.deleteOwnAccount(user, request);
    }

    public record DeviceTokenRequest(
        @NotBlank @Size(max = 512) String token,
        @NotNull DeviceToken.Platform platform,
        @Size(max = 40) String appVersion,
        @Pattern(regexp = "en|ta", message = "language must be 'en' or 'ta'") String language
    ) {}

    public record DeleteDeviceTokenRequest(
        @NotBlank @Size(max = 512) String token
    ) {}
}
