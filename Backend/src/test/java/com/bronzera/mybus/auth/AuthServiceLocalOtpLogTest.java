package com.bronzera.mybus.auth;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.bronzera.mybus.admin.AdminRepository;
import com.bronzera.mybus.driver.DriverRepository;
import com.bronzera.mybus.student.StudentRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class AuthServiceLocalOtpLogTest {

    private AuthService buildService(String... activeProfiles) {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles(activeProfiles);
        return new AuthService(
                mock(DriverRepository.class),
                mock(StudentRepository.class),
                mock(AdminRepository.class),
                mock(PasswordEncoder.class),
                mock(JwtService.class),
                mock(TokenVersionService.class),
                mock(JavaMailSender.class),
                mock(EntityManager.class),
                mock(StringRedisTemplate.class),
                env,
                Clock.fixed(Instant.parse("2026-12-17T06:00:00Z"), ZoneOffset.UTC),
                mock(GoogleTokenVerifier.class),
                "",
                10L
        );
    }

    @Test
    void logsCodeOnlyWithPrefixUnderLocalProfile() {
        Logger logger = (Logger) LoggerFactory.getLogger(AuthService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            AuthService service = buildService("local");
            String email = "secret.student@college.edu";
            String code = "482913";

            ReflectionTestUtils.invokeMethod(service, "sendOtpEmail", email, "Subject", code);

            assertEquals(1, appender.list.size());
            String message = appender.list.get(0).getFormattedMessage();
            assertEquals("[LOCAL OTP] 482913", message);
            assertFalse(message.contains(email), "Email must never be logged");
        } finally {
            logger.detachAppender(appender);
        }
    }

    @Test
    void returns503AndDoesNotLogCodeUnderProdProfile() {
        Logger logger = (Logger) LoggerFactory.getLogger(AuthService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            AuthService service = buildService("prod");
            String code = "915204";

            ResponseStatusException ex = assertThrows(
                    ResponseStatusException.class,
                    () -> ReflectionTestUtils.invokeMethod(service, "sendOtpEmail", "user@college.edu", "Subject", code)
            );

            assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatusCode());
            assertTrue(appender.list.stream().noneMatch(e -> e.getFormattedMessage().contains(code)));
            assertTrue(appender.list.stream().noneMatch(e -> e.getFormattedMessage().contains("[LOCAL OTP]")));
        } finally {
            logger.detachAppender(appender);
        }
    }
}
