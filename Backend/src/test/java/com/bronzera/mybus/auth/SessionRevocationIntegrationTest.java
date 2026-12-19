package com.bronzera.mybus.auth;

import com.bronzera.mybus.support.IntegrationTestBase;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;

import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SessionRevocationIntegrationTest extends IntegrationTestBase {

    @Autowired
    private JwtService jwtService;

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    @Test
    void studentLogoutAllRevokesOldTokenImmediately() throws Exception {
        Long collegeId = testData.createCollege("Revoke College", "rev.edu");
        Long studentId = testData.createStudent(collegeId, "REG-REV-1", false);
        String oldToken = jwtService.generateToken(studentId, "STUDENT", collegeId, null, 0);

        mockMvc.perform(get("/api/v1/me/route-pref")
                        .header("Authorization", "Bearer " + oldToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/me/logout-all")
                        .header("Authorization", "Bearer " + oldToken))
                .andExpect(status().isNoContent());

        // Revoked token must be rejected with 401
        mockMvc.perform(get("/api/v1/me/route-pref")
                        .header("Authorization", "Bearer " + oldToken))
                .andExpect(status().isUnauthorized());

        // Fresh token with new version works
        String newToken = jwtService.generateToken(studentId, "STUDENT", collegeId, null, 1);
        mockMvc.perform(get("/api/v1/me/route-pref")
                        .header("Authorization", "Bearer " + newToken))
                .andExpect(status().isOk());
    }

    @Test
    void adminPasswordResetInvalidatesOldAdminToken() throws Exception {
        Long collegeId = testData.createCollege("Admin Rev College", "arev.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@arev.edu", false);
        String oldAdminToken = jwtService.generateToken(adminId, "ADMIN", collegeId, null, 0);

        mockMvc.perform(get("/api/v1/buses")
                        .header("Authorization", "Bearer " + oldAdminToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/admins/" + adminId + "/reset-password")
                        .header("Authorization", "Bearer " + oldAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newPassword\":\"NewStrongPass123!\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/buses")
                        .header("Authorization", "Bearer " + oldAdminToken))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void legacyTokenWithoutTvClaimDefaultsToVersionZero() throws Exception {
        Long collegeId = testData.createCollege("Legacy College", "leg.edu");
        Long studentId = testData.createStudent(collegeId, "REG-LEG-1", false);

        Date now = new Date();
        String legacyToken = Jwts.builder()
                .subject(String.valueOf(studentId))
                .claim("role", "STUDENT")
                .claim("collegeId", collegeId)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + 60_000L))
                .signWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
                .compact();

        mockMvc.perform(get("/api/v1/me/route-pref")
                        .header("Authorization", "Bearer " + legacyToken))
                .andExpect(status().isOk());
    }

    @Test
    @SuppressWarnings("unchecked")
    void tokenVersionServiceFallsBackToDbWhenRedisIsDown() {
        Long collegeId = testData.createCollege("Fallback College", "fb.edu");
        Long studentId = testData.createStudent(collegeId, "REG-FB-1", false);

        StringRedisTemplate brokenRedis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> brokenOps = mock(ValueOperations.class);
        when(brokenRedis.opsForValue()).thenReturn(brokenOps);
        when(brokenOps.get(anyString())).thenThrow(new RuntimeException("Redis down"));

        TokenVersionService svc = new TokenVersionService(brokenRedis, jdbcTemplate);
        assertEquals(0, svc.getCurrentVersion("STUDENT", studentId));

        jdbcTemplate.update("UPDATE student SET token_version = 3 WHERE id = ?", studentId);
        assertEquals(3, svc.getCurrentVersion("STUDENT", studentId));
    }
}
