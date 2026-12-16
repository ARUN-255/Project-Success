package com.bronzera.mybus.observability;

import com.bronzera.mybus.auth.GoogleTokenVerifier;
import com.bronzera.mybus.route.RoutingClient;
import com.bronzera.mybus.support.TestcontainersConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "app.auth.rate-limit.max-ip-login-attempts=3",
                "app.auth.rate-limit.max-identifier-attempts=10"
        }
)
@Import(TestcontainersConfig.class)
class ForwardedIpRateLimitIntegrationTest {

    @MockitoBean private GoogleTokenVerifier googleTokenVerifier;
    @MockitoBean private RoutingClient routingClient;

    @Value("${local.server.port}")
    private int serverPort;

    @Autowired
    private StringRedisTemplate redisTemplate;

    private final HttpClient httpClient = HttpClient.newHttpClient();

    @BeforeEach
    void cleanRedis() {
        var conn = redisTemplate.getRequiredConnectionFactory().getConnection();
        conn.serverCommands().flushAll();
        conn.close();
    }

    @Test
    void forwardedFor_separatesCountersPerClientIpAndLimitsSameIpAfterCap() throws Exception {
        for (int i = 0; i < 3; i++) {
            HttpResponse<String> res = postLogin("198.51.100.10", "user" + i + "@college.edu");
            assertThat(res.statusCode()).isEqualTo(401);
        }

        HttpResponse<String> limited = postLogin("198.51.100.10", "user3@college.edu");
        assertThat(limited.statusCode()).isEqualTo(429);
        assertThat(limited.headers().firstValue("Retry-After")).isPresent();

        HttpResponse<String> otherIp = postLogin("198.51.100.20", "user4@college.edu");
        assertThat(otherIp.statusCode()).isEqualTo(401);
    }

    private HttpResponse<String> postLogin(String forwardedFor, String email) throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create("http://localhost:" + serverPort + "/api/v1/auth/admin/login"))
                .header("Content-Type", "application/json")
                .header("X-Forwarded-For", forwardedFor)
                .POST(HttpRequest.BodyPublishers.ofString(
                        "{\"email\":\"" + email + "\",\"password\":\"wrong-pass\"}"
                ))
                .build();
        return httpClient.send(req, HttpResponse.BodyHandlers.ofString());
    }
}
