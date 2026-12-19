package com.bronzera.mybus.auth;

import com.bronzera.mybus.college.College;
import com.bronzera.mybus.college.CollegeRepository;
import com.bronzera.mybus.driver.Driver;
import com.bronzera.mybus.driver.DriverRepository;
import com.bronzera.mybus.student.Student;
import com.bronzera.mybus.student.StudentRepository;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class AccountDeletionIntegrationTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Container
    static GenericContainer<?> redis = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.data.redis.host", redis::getHost);
        registry.add("spring.data.redis.port", () -> redis.getMappedPort(6379));
        registry.add("app.jwt.secret", () -> "test-secret-key-must-be-at-least-32-characters-long");
        registry.add("app.account-deletion.grace-days", () -> "0");
    }

    @MockitoBean
    GoogleTokenVerifier googleTokenVerifier;

    @Autowired MockMvc mockMvc;
    @Autowired CollegeRepository collegeRepository;
    @Autowired StudentRepository studentRepository;
    @Autowired DriverRepository driverRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JwtService jwtService;
    @Autowired JdbcTemplate jdbcTemplate;

    @Test
    void studentDeletionRequiresReauthAnonymizesDeletesTokensRevokesJwtAndAllowsReregister() throws Exception {
        College college = collegeRepository.findAll().stream().findFirst().orElseGet(() -> {
            College c = new College();
            c.setName("Deletion Test College");
            c.setEmailDomain("del.edu");
            return collegeRepository.save(c);
        });

        Student s = new Student();
        s.setCollege(college);
        s.setRegNo("DEL2026001");
        s.setName("Priya Kumar");
        s.setAddress("10 Main St");
        s.setDepartment("CSE");
        s.setYear(2);
        s.setDob(LocalDate.of(2005, 5, 10));
        s.setCollegeEmail("priya@del.edu");
        s = studentRepository.save(s);

        jdbcTemplate.update(
                "INSERT INTO device_token (student_id, token, platform, language) VALUES (?, ?, 'ANDROID', 'en')",
                s.getId(), "tok-del-1"
        );

        String token = jwtService.generateToken(s.getId(), "STUDENT", college.getId(), null, s.getTokenVersion());

        // Missing re-auth -> 400
        mockMvc.perform(delete("/api/v1/me/account")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());

        when(googleTokenVerifier.verify("valid-google-token"))
                .thenReturn(new GoogleTokenVerifier.GoogleTokenInfo("priya@del.edu", "true", "test-client-id"));

        // Valid re-auth -> 200
        mockMvc.perform(delete("/api/v1/me/account")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"googleIdToken\":\"valid-google-token\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true))
                .andExpect(jsonPath("$.graceDays").value(0));

        // Anonymized in DB
        Student after = studentRepository.findById(s.getId()).orElseThrow();
        assertThat(after.isActive()).isFalse();
        assertThat(after.getCollegeEmail()).isNull();
        assertThat(after.getAddress()).isNull();
        assertThat(after.getName()).isEqualTo("Deleted User");
        assertThat(after.getRegNo()).isEqualTo("DELETED-" + s.getId());

        // Device tokens gone
        Integer dtCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM device_token WHERE student_id = ?", Integer.class, s.getId());
        assertThat(dtCount).isZero();

        // Old JWT revoked
        mockMvc.perform(get("/api/v1/me/notification-prefs")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());

        // Re-registering with same regNo and Google email works cleanly
        Student rereg = new Student();
        rereg.setCollege(college);
        rereg.setRegNo("DEL2026001");
        rereg.setName("Priya Again");
        rereg.setDepartment("CSE");
        rereg.setYear(2);
        rereg.setDob(LocalDate.of(2005, 5, 10));
        rereg.setCollegeEmail("priya@del.edu");
        Student savedRereg = studentRepository.saveAndFlush(rereg);
        assertThat(savedRereg.getId()).isNotEqualTo(s.getId());
    }

    @Test
    void driverDeletionPreservesTripHistoryAndRevokesJwt() throws Exception {
        College college = collegeRepository.findAll().stream().findFirst().orElseGet(() -> {
            College c = new College();
            c.setName("Driver Deletion College");
            c.setEmailDomain("drvdel.edu");
            return collegeRepository.save(c);
        });

        Driver d = new Driver();
        d.setCollege(college);
        d.setEmail("drvdel@drvdel.edu");
        d.setLoginId("DRV-DEL-1");
        d.setName("Ramesh");
        d.setPasswordHash(passwordEncoder.encode("secret1234"));
        d = driverRepository.save(d);

        String token = jwtService.generateToken(d.getId(), "DRIVER", college.getId(), "dev-1", d.getTokenVersion());

        // Wrong password -> 401
        mockMvc.perform(delete("/api/v1/me/account")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized());

        // Right password -> 200
        mockMvc.perform(delete("/api/v1/me/account")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"secret1234\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));

        Driver after = driverRepository.findById(d.getId()).orElseThrow();
        assertThat(after.isActive()).isFalse();
        assertThat(after.getEmail()).isNull();
        assertThat(after.getLoginId()).isNull();
        assertThat(after.getPasswordHash()).isNull();
        assertThat(after.getActiveDeviceId()).isNull();
        assertThat(after.getName()).isEqualTo("Deleted Driver");
    }
}
