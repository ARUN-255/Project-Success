package com.bronzera.mybus.config;

import com.bronzera.mybus.auth.JwtAuthFilter;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;
    private final Environment environment;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter, Environment environment) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.environment = environment;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    @ConditionalOnWebApplication
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        boolean swaggerPermitted = !environment.acceptsProfiles(Profiles.of("prod"))
                && environment.getProperty("springdoc.swagger-ui.enabled", Boolean.class, true);

        return http
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> {
                    auth.dispatcherTypeMatchers(DispatcherType.ASYNC).permitAll();
                    auth.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll();
                    auth.requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/prometheus", "/actuator/metrics", "/actuator/metrics/**").permitAll();
                    if (swaggerPermitted) {
                        auth.requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**").permitAll();
                    }
                    auth.requestMatchers(HttpMethod.GET, "/api/v1/auth/config").permitAll();
                    auth.requestMatchers(HttpMethod.POST,
                                    "/api/v1/auth/driver/login",
                                    "/api/v1/auth/driver/send-otp",
                                    "/api/v1/auth/driver/verify-otp",
                                    "/api/v1/auth/driver/google",
                                    "/api/v1/auth/admin/login",
                                    "/api/v1/auth/admin/request-access",
                                    "/api/v1/auth/student/lookup",
                                    "/api/v1/auth/student/send-otp",
                                    "/api/v1/auth/student/verify-otp",
                                    "/api/v1/auth/student/google").permitAll()
                            .requestMatchers(HttpMethod.POST, "/api/v1/auth/driver/change-password")
                                    .hasAnyRole("DRIVER", "DRIVER_PENDING")
                            .requestMatchers(HttpMethod.GET, "/api/v1/colleges/**").permitAll()
                            .requestMatchers(HttpMethod.POST, "/api/v1/colleges/**").hasRole("OWNER")
                            .requestMatchers(HttpMethod.PATCH, "/api/v1/colleges/**").hasRole("OWNER")
                            .requestMatchers("/api/v1/owner/**").hasRole("OWNER")
                            .requestMatchers(HttpMethod.POST, "/api/v1/admins/*/request-owner-access")
                                    .hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.POST, "/api/v1/admins/*/reset-password")
                                    .hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers("/api/v1/admins/**", "/api/v1/audit-log/**").hasRole("OWNER")
                            .requestMatchers("/api/v1/admin/**").hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.GET, "/api/v1/buses/**", "/api/v1/routes/**", "/api/v1/schedules/**")
                                    .hasAnyRole("DRIVER", "STUDENT", "ADMIN", "OWNER")
                            .requestMatchers("/api/v1/buses/**", "/api/v1/routes/**", "/api/v1/schedules/**")
                                    .hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers("/api/v1/drivers/**").hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.DELETE, "/api/v1/me/account").hasAnyRole("STUDENT", "DRIVER")
                            .requestMatchers("/api/v1/me/**").hasRole("STUDENT")
                            .requestMatchers("/api/v1/admin/me/**").hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers("/api/v1/students/**").hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers("/api/v1/announcements/**").hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.POST, "/api/v1/trips/start").hasRole("DRIVER")
                            .requestMatchers(HttpMethod.POST, "/api/v1/trips/*/end")
                                    .hasAnyRole("DRIVER", "ADMIN", "OWNER")
                            .requestMatchers("/api/v1/dashboard/**").hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.GET, "/api/v1/trips/history", "/api/v1/trips/history/export")
                                    .hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.GET, "/api/v1/trips/**")
                                    .hasAnyRole("DRIVER", "STUDENT", "ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.POST, "/api/v1/locations/driver-ping").hasRole("DRIVER")
                            .requestMatchers(HttpMethod.POST, "/api/v1/locations/student-ping").hasRole("STUDENT")
                            .requestMatchers(HttpMethod.GET, "/api/v1/locations/live")
                                    .hasAnyRole("DRIVER", "STUDENT", "ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.POST, "/api/v1/requests").hasRole("STUDENT")
                            .requestMatchers(HttpMethod.GET, "/api/v1/requests/count")
                                    .hasAnyRole("DRIVER", "STUDENT", "ADMIN", "OWNER")
                            .requestMatchers("/api/v1/requests/**").hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.POST, "/api/v1/uploads/bus-photo").hasAnyRole("ADMIN", "OWNER")
                            .requestMatchers(HttpMethod.POST, "/api/v1/uploads/bug-screenshot").authenticated()
                            .requestMatchers(HttpMethod.POST, "/api/v1/bug-reports").authenticated()
                            .requestMatchers(HttpMethod.GET, "/api/v1/bug-reports").hasRole("OWNER")
                            .anyRequest().authenticated();
                })
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((req, res, authEx) -> {
                            res.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                            res.setContentType("application/json");
                            res.getWriter().write("{\"message\":\"Unauthorized\"}");
                        })
                        .accessDeniedHandler((req, res, accessEx) -> {
                            res.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            res.setContentType("application/json");
                            res.getWriter().write("{\"message\":\"Forbidden\"}");
                        }))
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }
}
