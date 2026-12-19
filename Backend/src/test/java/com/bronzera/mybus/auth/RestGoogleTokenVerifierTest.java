package com.bronzera.mybus.auth;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class RestGoogleTokenVerifierTest {

    @Test
    void parseClientIdsHandlesSingleMultipleAndBlankValues() {
        assertEquals(Set.of(), RestGoogleTokenVerifier.parseClientIds(""));
        assertEquals(Set.of(), RestGoogleTokenVerifier.parseClientIds("   "));
        assertEquals(Set.of("android-id"), RestGoogleTokenVerifier.parseClientIds("android-id"));
        assertEquals(
                Set.of("android-id", "web-id"),
                RestGoogleTokenVerifier.parseClientIds(" android-id , , web-id ")
        );
    }

    @Test
    void verifyAcceptsAnyConfiguredAudienceFromCommaSeparatedList() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        RestGoogleTokenVerifier verifier = new RestGoogleTokenVerifier("android.apps.googleusercontent.com, web.apps.googleusercontent.com", builder.build());

        server.expect(requestTo("https://oauth2.googleapis.com/tokeninfo?id_token=tok-web"))
                .andRespond(withSuccess(
                        "{\"email\":\"student@college.edu\",\"email_verified\":\"true\",\"aud\":\"web.apps.googleusercontent.com\"}",
                        MediaType.APPLICATION_JSON));

        GoogleTokenVerifier.GoogleTokenInfo info = verifier.verify("tok-web");
        assertEquals("student@college.edu", info.email());
        assertEquals("web.apps.googleusercontent.com", info.aud());
        server.verify();
    }

    @Test
    void verifyRejectsUnknownAudience() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        RestGoogleTokenVerifier verifier = new RestGoogleTokenVerifier("android.apps.googleusercontent.com, web.apps.googleusercontent.com", builder.build());

        server.expect(requestTo("https://oauth2.googleapis.com/tokeninfo?id_token=tok-bad"))
                .andRespond(withSuccess(
                        "{\"email\":\"student@college.edu\",\"email_verified\":\"true\",\"aud\":\"other.apps.googleusercontent.com\"}",
                        MediaType.APPLICATION_JSON));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> verifier.verify("tok-bad"));
        assertEquals(401, ex.getStatusCode().value());
        server.verify();
    }
}
