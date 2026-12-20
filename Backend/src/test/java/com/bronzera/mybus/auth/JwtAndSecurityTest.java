package com.bronzera.mybus.auth;

import com.bronzera.mybus.route.PolylineUtil;
import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;

import java.time.LocalTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class JwtAndSecurityTest extends IntegrationTestBase {

    @Autowired
    private JwtService jwtService;

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    @Test
    void jwt_validTokenParsesClaims() {
        String token = jwtService.generateToken(42L, "DRIVER", 7L, "device-1");
        Claims claims = jwtService.parseToken(token);

        assertEquals("42", claims.getSubject());
        assertEquals("DRIVER", claims.get("role", String.class));
        assertEquals(7L, claims.get("collegeId", Number.class).longValue());
        assertEquals("device-1", claims.get("deviceId", String.class));
    }

    @Test
    void jwt_expiredTokenRejected() {
        JwtService expiredJwtService = new JwtService(jwtSecret, -1000L, -1000L);
        String expired = expiredJwtService.generateToken(42L, "DRIVER", 7L, "device-1");

        assertThrows(ExpiredJwtException.class, () -> jwtService.parseToken(expired));
    }

    @Test
    void jwt_tamperedTokenRejected() {
        String token = jwtService.generateToken(42L, "STUDENT", 7L);
        int lastIdx = token.length() - 6;
        char flipped = token.charAt(lastIdx) == 'a' ? 'b' : 'a';
        String tampered = token.substring(0, lastIdx) + flipped;

        assertThrows(JwtException.class, () -> jwtService.parseToken(tampered));
    }

    @Test
    void security_unauthenticatedRequestReturns401() throws Exception {
        mockMvc.perform(post("/api/v1/admin/routes/1/path/generate"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void security_studentAndDriverForbiddenOnAdminEndpoints() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "drv1@test.edu", "dev-1");
        Long studentId = testData.createStudent(collegeId, "REG001", true);

        String driverJwt = testData.driverToken(driverId, collegeId, "dev-1");
        String studentJwt = testData.studentToken(studentId, collegeId);

        mockMvc.perform(post("/api/v1/admin/routes/1/path/generate")
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/routes/1/path/generate")
                        .header("Authorization", "Bearer " + driverJwt))
                .andExpect(status().isForbidden());
    }

    @Test
    void security_adminAndOwnerAllowedOnAdminEndpoints() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@test.edu", false);
        Long ownerId = testData.createAdmin(null, "owner@test.edu", true);
        Long busId = testData.createBus(collegeId, "101");
        Long routeId = testData.createRoute(busId, "North Loop");
        Long stop1 = testData.createStop(collegeId, "Stop A", 13.00, 80.00);
        Long stop2 = testData.createStop(collegeId, "Stop B", 13.02, 80.02);
        testData.addRouteStop(routeId, stop1, Trip.TripType.MORNING, 1, LocalTime.of(7, 30), LocalTime.of(16, 30));
        testData.addRouteStop(routeId, stop2, Trip.TripType.MORNING, 2, LocalTime.of(7, 45), LocalTime.of(16, 45));

        when(routingClient.maxWaypoints()).thenReturn(50);
        when(routingClient.getDrivingPath(anyList())).thenAnswer(inv -> inv.getArgument(0));

        mockMvc.perform(post("/api/v1/admin/routes/{routeId}/path/generate", routeId)
                        .param("trip", "MORNING")
                        .header("Authorization", "Bearer " + testData.adminToken(adminId, collegeId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].routeId").value(routeId));

        mockMvc.perform(post("/api/v1/admin/routes/{routeId}/path/generate", routeId)
                        .param("trip", "MORNING")
                        .header("Authorization", "Bearer " + testData.ownerToken(ownerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].routeId").value(routeId));
    }

    @Test
    void auth_driverGoogleLoginUsesVerifierAndReturnsJwt() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long driverId = testData.createDriver(collegeId, "drv1", "driver.one@gmail.com", null);

        when(googleTokenVerifier.verify("mock-google-id-token"))
                .thenReturn(new GoogleTokenVerifier.GoogleTokenInfo("driver.one@gmail.com", "true", "test-google-client-id"));

        mockMvc.perform(post("/api/v1/auth/driver/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"idToken":"mock-google-id-token","deviceId":"pixel-8"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.driverId").value(driverId))
                .andExpect(jsonPath("$.token").isNotEmpty());

        verify(googleTokenVerifier).verify("mock-google-id-token");
    }

    @Test
    void auth_studentGoogleLoginRejectsNonCollegeDomain() throws Exception {
        Long collegeId = testData.createCollege("Test College", "college.edu");
        Long studentId = testData.createStudent(collegeId, "REG100", true);
        jdbcTemplate.update("UPDATE student SET college_email = ? WHERE id = ?", "reg100@college.edu", studentId);
        String lookupToken = jwtService.generateLookupToken(studentId);

        when(googleTokenVerifier.verify("personal-gmail-token"))
                .thenReturn(new GoogleTokenVerifier.GoogleTokenInfo("student@gmail.com", "true", "test-google-client-id"));

        mockMvc.perform(post("/api/v1/auth/student/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"lookupToken":"%s","idToken":"personal-gmail-token"}
                                """.formatted(lookupToken)))
                .andExpect(status().isForbidden());
    }
}
