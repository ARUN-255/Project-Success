package com.bronzera.mybus.push;

import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.student.MeController;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/me")
public class AdminPushController {

    private final PushNotificationService pushNotificationService;

    public AdminPushController(PushNotificationService pushNotificationService) {
        this.pushNotificationService = pushNotificationService;
    }

    @PutMapping("/device-token")
    public ResponseEntity<Void> registerAdminDeviceToken(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody MeController.DeviceTokenRequest request
    ) {
        pushNotificationService.registerOrRefreshAdminToken(
            user.id(), request.token(), request.platform(), request.appVersion(), request.language()
        );
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/device-token")
    public ResponseEntity<Void> deleteAdminDeviceToken(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody MeController.DeleteDeviceTokenRequest request
    ) {
        pushNotificationService.deleteAdminToken(user.id(), request.token());
        return ResponseEntity.noContent().build();
    }
}
