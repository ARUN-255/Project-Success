package com.bronzera.mybus.bus;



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
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class BusImportService {

    private static final Logger log = LoggerFactory.getLogger(BusImportService.class);
    private static final int MAX_ROWS = 1000;
    private static final int MAX_IMPORTS_PER_HOUR = 20;

    private final BusRepository busRepository;
    private final CollegeRepository collegeRepository;
    private final StringRedisTemplate redisTemplate;

    public BusImportService(
            BusRepository busRepository,
            CollegeRepository collegeRepository,
            StringRedisTemplate redisTemplate
    ) {
        this.busRepository = busRepository;
        this.collegeRepository = collegeRepository;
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
        List<BusRow> validRows = new ArrayList<>();
        Set<String> seenBusNumbers = new HashSet<>();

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
                if (headers == null
                        || !headers.containsKey("bus_number")
                        || !headers.containsKey("registration_number")
                        || !headers.containsKey("bus_type")) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "CSV header must include bus_number, registration_number, bus_type"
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

                    String busNumber = record.get("bus_number").trim();
                    String regNumber = record.get("registration_number").trim().toUpperCase();
                    String busType = record.get("bus_type").trim().toUpperCase();

                    if (busNumber.isEmpty() || regNumber.isEmpty() || busType.isEmpty()) {
                        errors.add("Row " + rowNum + ": bus_number, registration_number, and bus_type are required");
                        continue;
                    }
                    if (!"AC".equals(busType) && !"NON_AC".equals(busType)) {
                        errors.add("Row " + rowNum + ": bus_type must be AC or NON_AC");
                        continue;
                    }
                    if (busNumber.length() > 30 || regNumber.length() > 30) {
                        errors.add("Row " + rowNum + ": bus_number and registration_number must be <= 30 characters");
                        continue;
                    }
                    String key = busNumber.toUpperCase();
                    if (!seenBusNumbers.add(key)) {
                        errors.add("Row " + rowNum + ": duplicate bus_number in CSV (" + busNumber + ")");
                        continue;
                    }
                    if (busRepository.existsByCollegeIdAndBusNumberIgnoreCase(collegeId, busNumber)) {
                        errors.add("Row " + rowNum + ": bus_number already exists (" + busNumber + ")");
                        continue;
                    }

                    validRows.add(new BusRow(busNumber, regNumber, busType));
                }
            }
        } catch (IOException | IllegalArgumentException | UncheckedIOException e) {
            log.warn("Invalid bus CSV import: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid CSV file");
        }

        if (!dryRun && errors.isEmpty()) {
            for (BusRow row : validRows) {
                Bus bus = new Bus();
                bus.setCollege(college);
                bus.setBusNumber(row.busNumber());
                bus.setRegistrationNumber(row.registrationNumber());
                bus.setBusType(row.busType());
                try {
                    busRepository.saveAndFlush(bus);
                } catch (DataIntegrityViolationException e) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Duplicate bus number: " + row.busNumber());
                }
            }
        }

        return new ImportResult(validRows.size(), errors.size(), errors, validRows);
    }

    private void checkRateLimit(Long adminId) {
        if (adminId == null) return;
        String key = "import:bus:rate:" + adminId;
        try {
            Long count = RedisRateLimits.incrementWithExpiry(redisTemplate, key, Duration.ofHours(1));
            if (count != null && count > MAX_IMPORTS_PER_HOUR) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many CSV import requests");
            }
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis rate limit skipped for bus import: {}", e.getMessage());
        }
    }

    public record BusRow(String busNumber, String registrationNumber, String busType) {}

    public record ImportResult(int validCount, int errorCount, List<String> errors, List<BusRow> validRows) {}
}
