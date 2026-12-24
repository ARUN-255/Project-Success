package com.bronzera.mybus.driver;



import org.springframework.dao.DataIntegrityViolationException;
import com.bronzera.mybus.config.RedisRateLimits;
import com.bronzera.mybus.college.College;
import com.bronzera.mybus.college.CollegeRepository;

import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class DriverImportService {

    private static final Logger log = LoggerFactory.getLogger(DriverImportService.class);
    private static final int MAX_ROWS = 1000;
    private static final int MAX_IMPORTS_PER_HOUR = 20;

    private final DriverRepository driverRepository;
    private final CollegeRepository collegeRepository;
    private final PasswordEncoder passwordEncoder;
    private final StringRedisTemplate redisTemplate;

    public DriverImportService(
            DriverRepository driverRepository,
            CollegeRepository collegeRepository,
            PasswordEncoder passwordEncoder,
            StringRedisTemplate redisTemplate
    ) {
        this.driverRepository = driverRepository;
        this.collegeRepository = collegeRepository;
        this.passwordEncoder = passwordEncoder;
        this.redisTemplate = redisTemplate;
    }

    @Transactional
    public ImportResult processCsv(Long adminId, Long collegeId, MultipartFile file, boolean dryRun) {
        checkRateLimit(adminId);
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "CSV file is empty");
        }
        College college = collegeRepository.findById(collegeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "College not found"));

        List<String> errors = new ArrayList<>();
        List<DriverRowInternal> pending = new ArrayList<>();
        List<DriverPreviewRow> validRows = new ArrayList<>();
        Set<String> seenEmails = new HashSet<>();
        Set<String> seenLoginIds = new HashSet<>();

        CSVFormat format = CSVFormat.DEFAULT.builder()
                .setHeader()
                .setSkipHeaderRecord(true)
                .setIgnoreHeaderCase(true)
                .setTrim(true)
                .build();

        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
            reader.mark(1);
            if (reader.read() != 0xFEFF) {
                reader.reset();
            }
            try (CSVParser parser = format.parse(reader)) {
                Map<String, Integer> headers = parser.getHeaderMap();
                if (headers == null || !headers.containsKey("email") || !headers.containsKey("name")) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "CSV header must include email, name (optional: login_id, password, dob)"
                    );
                }

                for (CSVRecord record : parser) {
                    long rowNum = record.getRecordNumber();
                    if (rowNum > MAX_ROWS) {
                        throw new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                "CSV exceeds maximum of " + MAX_ROWS + " rows"
                        );
                    }

                    String email = record.get("email").trim().toLowerCase();
                    String name = record.get("name").trim();
                    String loginId = record.isMapped("login_id") ? record.get("login_id").trim() : "";
                    String password = record.isMapped("password") ? record.get("password").trim() : "";
                    String dobStr = record.isMapped("dob") ? record.get("dob").trim() : "";

                    if (email.isEmpty() || name.isEmpty()) {
                        errors.add("Row " + rowNum + ": email and name are required");
                        continue;
                    }
                    if (!email.contains("@") || email.length() > 255) {
                        errors.add("Row " + rowNum + ": invalid email (" + email + ")");
                        continue;
                    }
                    if (!seenEmails.add(email)) {
                        errors.add("Row " + rowNum + ": duplicate email in CSV (" + email + ")");
                        continue;
                    }
                    if (driverRepository.existsByEmailIgnoreCase(email)) {
                        errors.add("Row " + rowNum + ": email already exists (" + email + ")");
                        continue;
                    }

                    String cleanLoginId = loginId.isEmpty() ? null : loginId;
                    if (cleanLoginId != null) {
                        if (!seenLoginIds.add(cleanLoginId.toLowerCase())) {
                            errors.add("Row " + rowNum + ": duplicate login_id in CSV (" + cleanLoginId + ")");
                            continue;
                        }
                        if (driverRepository.existsByLoginIdIgnoreCase(cleanLoginId)) {
                            errors.add("Row " + rowNum + ": login_id already exists (" + cleanLoginId + ")");
                            continue;
                        }
                    }

                    if (!password.isEmpty() && password.length() < 8) {
                        errors.add("Row " + rowNum + ": password must be at least 8 characters");
                        continue;
                    }

                    LocalDate dob = null;
                    if (!dobStr.isEmpty()) {
                        try {
                            dob = LocalDate.parse(dobStr);
                        } catch (Exception ex) {
                            errors.add("Row " + rowNum + ": invalid dob (use YYYY-MM-DD)");
                            continue;
                        }
                    }

                    pending.add(new DriverRowInternal(email, name, cleanLoginId, password.isEmpty() ? null : password, dob));
                    validRows.add(new DriverPreviewRow(email, name, cleanLoginId, dob != null ? dob.toString() : null));
                }
            }
        } catch (IOException | IllegalArgumentException | UncheckedIOException e) {
            log.warn("Invalid driver CSV import: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid CSV file");
        }

        if (!dryRun && errors.isEmpty()) {
            for (DriverRowInternal row : pending) {
                Driver driver = new Driver();
                driver.setCollege(college);
                driver.setEmail(row.email());
                driver.setName(row.name());
                driver.setLoginId(row.loginId());
                if (row.password() != null) {
                    driver.setPasswordHash(passwordEncoder.encode(row.password()));
                }
                driver.setDob(row.dob());
                driver.setMustChangePassword(false);
                try {
                    driverRepository.saveAndFlush(driver);
                } catch (DataIntegrityViolationException e) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Duplicate driver email or login ID: " + row.loginId());
                }
            }
        }

        return new ImportResult(validRows.size(), errors.size(), errors, validRows);
    }

    private void checkRateLimit(Long adminId) {
        if (adminId == null) return;
        String key = "import:driver:rate:" + adminId;
        try {
            Long count = RedisRateLimits.incrementWithExpiry(redisTemplate, key, Duration.ofHours(1));
            if (count != null && count > MAX_IMPORTS_PER_HOUR) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many CSV import requests");
            }
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis rate limit skipped for driver import: {}", e.getMessage());
        }
    }

    private record DriverRowInternal(String email, String name, String loginId, String password, LocalDate dob) {}

    public record DriverPreviewRow(String email, String name, String loginId, String dob) {}

    public record ImportResult(int validCount, int errorCount, List<String> errors, List<DriverPreviewRow> validRows) {}
}
