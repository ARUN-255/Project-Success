package com.bronzera.mybus.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthConfigController {

    private final boolean googleEnabled;
    private final boolean otpEnabled;

    public AuthConfigController(
            @Value("${app.google.client-ids:${app.google.client-id:}}") String googleClientIds,
            @Value("${spring.mail.username:}") String mailUsername
    ) {
        this.googleEnabled = !RestGoogleTokenVerifier.parseClientIds(googleClientIds).isEmpty();
        this.otpEnabled = mailUsername != null && !mailUsername.isBlank();
    }

    @GetMapping("/config")
    public AuthConfigResponse getConfig() {
        return new AuthConfigResponse(googleEnabled, otpEnabled);
    }

    public record AuthConfigResponse(boolean googleEnabled, boolean otpEnabled) {}
}
