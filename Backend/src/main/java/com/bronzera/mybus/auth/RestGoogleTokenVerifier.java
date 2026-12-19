package com.bronzera.mybus.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class RestGoogleTokenVerifier implements GoogleTokenVerifier {

    private static final Logger log = LoggerFactory.getLogger(RestGoogleTokenVerifier.class);

    private final Set<String> allowedClientIds;
    private final RestClient restClient;

    @Autowired
    public RestGoogleTokenVerifier(
            @Value("${app.google.client-ids:${app.google.client-id:}}") String googleClientIds) {
        this(googleClientIds, buildDefaultRestClient());
    }

    RestGoogleTokenVerifier(String googleClientIds, RestClient restClient) {
        this.allowedClientIds = parseClientIds(googleClientIds);
        this.restClient = restClient;
    }

    private static RestClient buildDefaultRestClient() {
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        requestFactory.setReadTimeout(Duration.ofSeconds(5));
        return RestClient.builder().requestFactory(requestFactory).build();
    }

    Set<String> allowedClientIds() {
        return allowedClientIds;
    }

    static Set<String> parseClientIds(String raw) {
        if (raw == null || raw.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    @Override
    public GoogleTokenInfo verify(String idToken) {
        if (allowedClientIds.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Google login is not configured");
        }

        GoogleTokenInfo info;
        try {
            info = restClient.get()
                    .uri("https://oauth2.googleapis.com/tokeninfo?id_token={idToken}", idToken.trim())
                    .retrieve()
                    .body(GoogleTokenInfo.class);
        } catch (HttpClientErrorException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Google ID token");
        } catch (Exception e) {
            log.warn("Google token verification failed: {}", e.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Unable to verify Google token. Try again shortly");
        }

        if (info == null || !"true".equalsIgnoreCase(info.email_verified())
                || info.email() == null || info.email().isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google email is not verified");
        }
        if (info.aud() == null || !allowedClientIds.contains(info.aud().trim())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google token audience mismatch");
        }
        return info;
    }
}
