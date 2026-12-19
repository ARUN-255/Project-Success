package com.bronzera.mybus.push;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;

@Configuration
public class PushConfig {

    private static final Logger log = LoggerFactory.getLogger(PushConfig.class);
    private static final String APP_NAME = "mybus-fcm";

    @Bean
    @ConditionalOnMissingBean(PushSender.class)
    public PushSender pushSender(
        @Value("${app.push.firebase-credentials-file:}") String credentialsFile
    ) {
        if (credentialsFile == null || credentialsFile.isBlank()) {
            log.info("Push notifications are disabled (FIREBASE_CREDENTIALS_FILE is not set)");
            return new NoOpPushSender();
        }

        try (InputStream stream = new FileInputStream(credentialsFile.trim())) {
            FirebaseApp app = FirebaseApp.getApps().stream()
                .filter(existing -> APP_NAME.equals(existing.getName()))
                .findFirst()
                .orElseGet(() -> buildFirebaseApp(stream));
            log.info("Push notifications enabled via Firebase Cloud Messaging");
            return new FirebasePushSender(app);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to initialize Firebase credentials from configured path", e);
        }
    }

    private FirebaseApp buildFirebaseApp(InputStream stream) {
        try {
            FirebaseOptions options = FirebaseOptions.builder()
                .setCredentials(GoogleCredentials.fromStream(stream))
                .build();
            return FirebaseApp.initializeApp(options, APP_NAME);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to read Firebase service-account credentials", e);
        }
    }
}
