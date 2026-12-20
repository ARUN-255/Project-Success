package com.bronzera.mybus.support;

import com.bronzera.mybus.auth.GoogleTokenVerifier;
import com.bronzera.mybus.route.RoutingClient;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Objects;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
public abstract class IntegrationTestBase {

    @MockitoBean
    protected GoogleTokenVerifier googleTokenVerifier;

    @MockitoBean
    protected RoutingClient routingClient;

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected MutableClock testClock;

    @Autowired
    protected StringRedisTemplate redisTemplate;

    @Autowired
    protected JdbcTemplate jdbcTemplate;

    @Autowired
    protected TestDataHelper testData;

    @BeforeEach
    void resetState() {
        testClock.reset();
        Objects.requireNonNull(redisTemplate.getConnectionFactory())
                .getConnection()
                .serverCommands()
                .flushDb();
        jdbcTemplate.execute(
                "TRUNCATE TABLE admin_access_request, owner_invite_code, admin_audit_log, announcement, device_token, alert, bus_request, stop_arrival, location_ping, trip, " +
                "student_route_pref, route_path, route_stop, run_schedule, route, stop, " +
                "bus, student, driver, admin, college, bug_report, email_otp " +
                "RESTART IDENTITY CASCADE"
        );
    }
}
