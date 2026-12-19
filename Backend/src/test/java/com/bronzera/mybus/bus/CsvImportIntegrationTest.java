package com.bronzera.mybus.bus;

import com.bronzera.mybus.admin.Admin;
import com.bronzera.mybus.admin.AdminRepository;
import com.bronzera.mybus.auth.JwtService;
import com.bronzera.mybus.college.College;
import com.bronzera.mybus.college.CollegeRepository;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class CsvImportIntegrationTest {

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
    }

    @Autowired MockMvc mockMvc;
    @Autowired CollegeRepository collegeRepository;
    @Autowired AdminRepository adminRepository;
    @Autowired BusRepository busRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JwtService jwtService;

    @Test
    void busImportDetectsDuplicatesSeparatesGoodAndBadRowsAndEnforcesTenantIsolation() throws Exception {
        College c1 = new College();
        c1.setName("Import College A");
        c1.setEmailDomain("imp-a.edu");
        c1 = collegeRepository.save(c1);

        College c2 = new College();
        c2.setName("Import College B");
        c2.setEmailDomain("imp-b.edu");
        c2 = collegeRepository.save(c2);

        Admin adminA = new Admin();
        adminA.setCollege(c1);
        adminA.setEmail("admin@imp-a.edu");
        adminA.setPasswordHash(passwordEncoder.encode("secret1234"));
        adminA.setOwner(false);
        adminA = adminRepository.save(adminA);

        String tokenA = jwtService.generateToken(adminA.getId(), "ADMIN", c1.getId(), null, 0);

        String csv = String.join("\n",
                "bus_number,registration_number,bus_type",
                "B101,TN01AB1234,AC",
                "B101,TN01AB9999,AC",
                "B102,TN01CD5678,INVALID"
        );
        MockMultipartFile file = new MockMultipartFile(
                "file", "buses.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));

        // Partial-failure dry-run preview: 1 valid, 2 errors, nothing saved
        mockMvc.perform(multipart("/api/v1/buses/import")
                        .file(file)
                        .param("dryRun", "true")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.validCount").value(1))
                .andExpect(jsonPath("$.errorCount").value(2));

        assertThat(busRepository.existsByCollegeIdAndBusNumberIgnoreCase(c1.getId(), "B101")).isFalse();

        // Tenant isolation: admin A cannot import into college B
        mockMvc.perform(multipart("/api/v1/buses/import")
                        .file(file)
                        .param("collegeId", String.valueOf(c2.getId()))
                        .param("dryRun", "true")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        // Clean confirm imports row
        String cleanCsv = "bus_number,registration_number,bus_type\nB101,TN01AB1234,AC\n";
        MockMultipartFile cleanFile = new MockMultipartFile(
                "file", "buses.csv", "text/csv", cleanCsv.getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(multipart("/api/v1/buses/import")
                        .file(cleanFile)
                        .param("dryRun", "false")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.validCount").value(1))
                .andExpect(jsonPath("$.errorCount").value(0));

        assertThat(busRepository.existsByCollegeIdAndBusNumberIgnoreCase(c1.getId(), "B101")).isTrue();
    }
}
