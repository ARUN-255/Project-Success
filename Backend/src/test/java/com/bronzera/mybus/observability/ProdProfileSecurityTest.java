package com.bronzera.mybus.observability;

import com.bronzera.mybus.auth.GoogleTokenVerifier;
import com.bronzera.mybus.route.RoutingClient;
import com.bronzera.mybus.support.TestcontainersConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@ActiveProfiles("prod")
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class ProdProfileSecurityTest {

    @Autowired private MockMvc mockMvc;
    @MockitoBean private GoogleTokenVerifier googleTokenVerifier;
    @MockitoBean private RoutingClient routingClient;

    @Test
    void prodProfile_swaggerEndpointsAreNotServed() throws Exception {
        mockMvc.perform(get("/v3/api-docs")).andExpect(status().is4xxClientError());
        mockMvc.perform(get("/swagger-ui/index.html")).andExpect(status().is4xxClientError());
    }
}
