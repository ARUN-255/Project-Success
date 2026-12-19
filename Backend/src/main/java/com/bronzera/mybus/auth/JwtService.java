package com.bronzera.mybus.auth;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Service
public class JwtService{

    private final SecretKey key;
    private final long expirationMs;
    private final long adminExpirationMs;

    public JwtService(
        @Value("${app.jwt.secret}") String secret,
        @Value("${app.jwt.expiration-ms}") long expirationMs,
        @Value("${app.jwt.admin-expiration-ms}") long adminExpirationMs
    ){
        if(secret == null || secret.isBlank() || "CHANGE_ME".equals(secret) || "replace_with_openssl_rand_base64_48".equals(secret)){
            throw new IllegalStateException("JWT_SECRET must be set to a real secret");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirationMs = expirationMs;
        this.adminExpirationMs = adminExpirationMs;
    }
    public String generateToken(Long userId, String role, Long collegeId){
        return generateToken(userId, role, collegeId, null);
    }

    public String generateToken(Long userId, String role, Long collegeId, String deviceId){
        return generateToken(userId, role, collegeId, deviceId, 0);
    }

    public String generateToken(Long userId, String role, Long collegeId, String deviceId, int tokenVersion){
        Date now = new Date();
        long ttl = ("ADMIN".equals(role) || "OWNER".equals(role)) ? adminExpirationMs : expirationMs;
        Date expiry = new Date(now.getTime() + ttl);
        var builder = Jwts.builder()
        .subject(String.valueOf(userId))
        .claim("role", role)
        .claim("tv", tokenVersion)
        .issuedAt(now)
        .expiration(expiry);

        if (collegeId != null) {
            builder.claim("collegeId", collegeId);
        }
        if (deviceId != null && !deviceId.isBlank()) {
            builder.claim("deviceId", deviceId);
        }

        return builder.signWith(key).compact();
    }

    public String generateLookupToken(Long studentId){
        Date now = new Date();
        Date expiry = new Date(now.getTime() + 10 * 60 * 1000L);
        return Jwts.builder()
        .subject(String.valueOf(studentId)).claim("role", "STUDENT_LOOKUP")
        .issuedAt(now).expiration(expiry).signWith(key).compact();
    }

    public  Claims parseToken(String token){
        return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
    }
}