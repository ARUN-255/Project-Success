package com.bronzera.mybus.auth;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

public interface GoogleTokenVerifier {

    GoogleTokenInfo verify(String idToken);

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GoogleTokenInfo(String email, String email_verified, String aud) {}
}
