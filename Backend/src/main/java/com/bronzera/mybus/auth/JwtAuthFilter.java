package com.bronzera.mybus.auth;

import com.bronzera.mybus.admin.Admin;
import com.bronzera.mybus.admin.AdminRepository;
import com.bronzera.mybus.driver.Driver;
import com.bronzera.mybus.driver.DriverRepository;
import com.bronzera.mybus.student.Student;
import com.bronzera.mybus.student.StudentRepository;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthFilter extends OncePerRequestFilter{

    private final JwtService jwtService;
    private final DriverRepository driverRepository;
    private final StudentRepository studentRepository;
    private final AdminRepository adminRepository;
    private final TokenVersionService tokenVersionService;

    public JwtAuthFilter(
        JwtService jwtService,
        DriverRepository driverRepository,
        StudentRepository studentRepository,
        AdminRepository adminRepository,
        TokenVersionService tokenVersionService
    ){
        this.jwtService = jwtService;
        this.driverRepository = driverRepository;
        this.studentRepository = studentRepository;
        this.adminRepository = adminRepository;
        this.tokenVersionService = tokenVersionService;
    }
    @Override
    protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain 
    ) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if(header == null || !header.startsWith("Bearer ")){
            filterChain.doFilter(request,response);
            return;
        }

        String token = header.substring(7).trim();
        try{
            Claims claims = jwtService.parseToken(token);
            String role = claims.get("role", String.class);
            if(role == null || "STUDENT_LOOKUP".equals(role)){
                SecurityContextHolder.clearContext();
                filterChain.doFilter(request, response);
                return;
            }

            Long userId = Long.parseLong(claims.getSubject());
            Number colNum = claims.get("collegeId", Number.class);
            Long collegeId = colNum != null ? colNum.longValue() : null;
            String deviceId = claims.get("deviceId", String.class);
            // Legacy tokens without 'tv' claim default to version 0 so no users are logged out on deploy.
            Number tvNum = claims.get("tv", Number.class);
            int tokenVersion = tvNum != null ? tvNum.intValue() : 0;

            String authorityRole = role;
            if("DRIVER".equals(role)){
                Driver driver = driverRepository.findById(userId).orElse(null);
                if(driver == null || !driver.isActive()){
                    SecurityContextHolder.clearContext();
                    filterChain.doFilter(request, response);
                    return;
                }

                if(driver.getActiveDeviceId() != null && !driver.getActiveDeviceId().equals(deviceId)){
                    SecurityContextHolder.clearContext();
                    filterChain.doFilter(request, response);
                    return;
                }

                if(driver.isMustChangePassword()){
                    authorityRole = "DRIVER_PENDING";
                }
            } else if("STUDENT".equals(role)){
                Student student = studentRepository.findById(userId).orElse(null);
                if(student == null || !student.isActive()){
                    SecurityContextHolder.clearContext();
                    filterChain.doFilter(request, response);
                    return;
                }
            } else if("ADMIN".equals(role) || "OWNER".equals(role)){
                Admin admin = adminRepository.findById(userId).orElse(null);
                if(admin == null || !admin.isActive()){
                    SecurityContextHolder.clearContext();
                    filterChain.doFilter(request, response);
                    return;
                }
            } else {
                SecurityContextHolder.clearContext();
                filterChain.doFilter(request, response);
                return;
            }

            int currentVersion = tokenVersionService.getCurrentVersion(role, userId);
            if (currentVersion != tokenVersion) {
                SecurityContextHolder.clearContext();
                filterChain.doFilter(request, response);
                return;
            }

            AuthUser authUser = new AuthUser(userId, role, collegeId, deviceId);
            UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                authUser, null, List.of(new SimpleGrantedAuthority("ROLE_" + authorityRole))
            );
            SecurityContextHolder.getContext().setAuthentication(auth);
        } catch (Exception e){
            SecurityContextHolder.clearContext();
        }
        filterChain.doFilter(request, response);
    }
}