package com.bronzera.mybus.auth;

import com.bronzera.mybus.support.TestcontainersConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "app.google.client-ids=android-client.apps.googleusercontent.com,web-client.apps.googleusercontent.com",
        "spring.mail.username="
})
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class ProductionStartupIntegrationTest {

    @Autowired
    private GoogleTokenVerifier googleTokenVerifier;

    @Autowired
    private MockMvc mockMvc;

    @Test
    void contextBootsWithRealGoogleTokenVerifierAndMultipleAudiences() throws Exception {
        assertThat(googleTokenVerifier).isInstanceOf(RestGoogleTokenVerifier.class);
        RestGoogleTokenVerifier verifier = (RestGoogleTokenVerifier) googleTokenVerifier;
        assertThat(verifier.allowedClientIds())
                .containsExactlyInAnyOrder(
                        "android-client.apps.googleusercontent.com",
                        "web-client.apps.googleusercontent.com"
                );

        mockMvc.perform(get("/api/v1/auth/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.googleEnabled").value(true))
                .andExpect(jsonPath("$.otpEnabled").value(false));
    }
}
