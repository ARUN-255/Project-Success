package com.bronzera.mybus.observability;

import com.bronzera.mybus.auth.GoogleTokenVerifier;
import com.bronzera.mybus.route.RoutingClient;
import com.bronzera.mybus.support.TestcontainersConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "management.server.port=0")
@Import(TestcontainersConfig.class)
class ActuatorPortIntegrationTest {

    @MockitoBean private GoogleTokenVerifier googleTokenVerifier;
    @MockitoBean private RoutingClient routingClient;

    @Value("${local.server.port}") private int serverPort;
    @Value("${local.management.port}") private int managementPort;

    private final RestClient restClient = RestClient.create();

    @Test
    void managementPort_healthReturnsStatusOnlyWithoutDetails() {
        ResponseEntity<String> res = restClient.get()
                .uri("http://localhost:" + managementPort + "/actuator/health")
                .retrieve()
                .toEntity(String.class);

        assertThat(res.getStatusCode().value()).isEqualTo(200);
        assertThat(res.getBody()).contains("\"status\":\"UP\"");
        assertThat(res.getBody()).doesNotContain("components");
        assertThat(res.getBody()).doesNotContain("details");
    }

    @Test
    void mainPort_actuatorPrometheusReturns404() {
        assertThatThrownBy(() -> restClient.get()
                .uri("http://localhost:" + serverPort + "/actuator/prometheus")
                .retrieve()
                .toBodilessEntity())
                .isInstanceOf(HttpClientErrorException.NotFound.class);
    }
}
