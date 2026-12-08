package com.bronzera.mybus.route;

import com.bronzera.mybus.trip.Trip;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Date;
import java.sql.Time;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Component
@Profile("seed")
public class RouteSeedRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(RouteSeedRunner.class);

    private final JdbcTemplate jdbcTemplate;
    private final RoutePathService routePathService;
    private final PasswordEncoder passwordEncoder;

    public RouteSeedRunner(
        JdbcTemplate jdbcTemplate,
        RoutePathService routePathService,
        PasswordEncoder passwordEncoder
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.routePathService = routePathService;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) throws Exception {
        String csvArg = null;
        boolean generatePaths = false;
        for (String arg : args) {
            if (arg.startsWith("--csv=")) {
                csvArg = arg.substring("--csv=".length());
            } else if ("--generate-paths".equals(arg)) {
                generatePaths = true;
            }
        }

        ensureDemoCollegeAndUsers();

        Path csvPath = resolveCsvPath(csvArg);
        if (csvPath == null || !Files.exists(csvPath)) {
            log.warn("No seed CSV found; skipping route import.");
            return;
        }

        Map<Long, Set<Trip.TripType>> importedRouteTrips = new LinkedHashMap<>();
        try (BufferedReader reader = Files.newBufferedReader(csvPath)) {
            String line;
            boolean header = true;
            while ((line = reader.readLine()) != null) {
                if (header) {
                    header = false;
                    continue;
                }
                if (line.isBlank()) {
                    continue;
                }
                String[] cols = line.split(",", -1);
                if (cols.length < 9) {
                    log.warn("Skipping malformed CSV row: {}", line);
                    continue;
                }

                String collegeCode = cols[0].trim();
                String routeName = cols[1].trim();
                String busNumber = cols[2].trim();
                int stopOrder = Integer.parseInt(cols[3].trim());
                String stopName = cols[4].trim();
                double lat = Double.parseDouble(cols[5].trim());
                double lon = Double.parseDouble(cols[6].trim());
                LocalTime morning = LocalTime.parse(cols[7].trim());
                LocalTime evening = LocalTime.parse(cols[8].trim());
                Trip.TripType tripType = (cols.length >= 10 && !cols[9].trim().isEmpty())
                        ? Trip.TripType.valueOf(cols[9].trim().toUpperCase())
                        : Trip.TripType.MORNING;

                Long collegeId = upsertCollege(collegeCode);
                Long busId = upsertBus(collegeId, busNumber);
                Long stopId = upsertStop(collegeId, stopName, lat, lon);
                Long routeId = upsertRoute(collegeId, busId, routeName);
                upsertRouteStop(routeId, stopId, tripType, stopOrder, morning, evening);
                importedRouteTrips.computeIfAbsent(routeId, k -> new LinkedHashSet<>()).add(tripType);
            }
        }

        log.info("Imported/verified {} route(s) from {}", importedRouteTrips.size(), csvPath);

        if (generatePaths) {
            for (Map.Entry<Long, Set<Trip.TripType>> entry : importedRouteTrips.entrySet()) {
                Long routeId = entry.getKey();
                for (Trip.TripType tripType : entry.getValue()) {
                    try {
                        RoutePathService.RoutePathResponse res = routePathService.generate(routeId, tripType);
                        log.info("Generated {} path for route {} ({} m)", tripType, routeId, res.lengthM());
                    } catch (Exception e) {
                        log.error("Failed to generate {} path for route {}: {}", tripType, routeId, e.getMessage());
                    }
                }
            }
        }
    }

    private void ensureDemoCollegeAndUsers() {
        Long demoCollegeId = upsertCollege("DEMO");

        jdbcTemplate.update(
            "INSERT INTO student (college_id, reg_no, name, address, department, year, dob, active) " +
            "VALUES (?, 'DEMO001', 'Demo Student', 'Demo Campus', 'CSE', 2, ?, true) " +
            "ON CONFLICT (college_id, reg_no) DO NOTHING",
            demoCollegeId,
            Date.valueOf(LocalDate.of(2004, 1, 1))
        );

        String dummyHash = passwordEncoder.encode("DemoPass1234");
        jdbcTemplate.update(
            "INSERT INTO driver (college_id, login_id, email, name, password_hash, dob, must_change_password, active) " +
            "VALUES (?, 'demodriver', 'demodriver@demo.edu', 'Demo Driver', ?, ?, false, true) " +
            "ON CONFLICT (login_id) DO NOTHING",
            demoCollegeId,
            dummyHash,
            Date.valueOf(LocalDate.of(1990, 1, 1))
        );
    }

    private Long upsertCollege(String code) {
        String name = "DEMO".equalsIgnoreCase(code) ? "Demo College" : code;
        String domain = "DEMO".equalsIgnoreCase(code) ? "demo.edu" : code.toLowerCase() + ".edu";

        jdbcTemplate.update(
            "INSERT INTO college (name, email_domain) VALUES (?, ?) ON CONFLICT (name) DO NOTHING",
            name, domain
        );
        return jdbcTemplate.queryForObject(
            "SELECT id FROM college WHERE name = ?",
            Long.class,
            name
        );
    }

    private Long upsertBus(Long collegeId, String busNumber) {
        String regNo = "TN00" + busNumber.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO bus (college_id, bus_number, registration_number, bus_type, active) " +
            "VALUES (?, ?, ?, 'NON_AC', true) ON CONFLICT (college_id, bus_number) DO NOTHING",
            collegeId, busNumber, regNo
        );
        return jdbcTemplate.queryForObject(
            "SELECT id FROM bus WHERE college_id = ? AND bus_number = ?",
            Long.class,
            collegeId, busNumber
        );
    }

    private Long upsertStop(Long collegeId, String name, double lat, double lon) {
        List<Long> ids = jdbcTemplate.queryForList(
            "SELECT id FROM stop WHERE college_id = ? AND name = ?",
            Long.class,
            collegeId, name
        );
        if (!ids.isEmpty()) {
            return ids.get(0);
        }
        return jdbcTemplate.queryForObject(
            "INSERT INTO stop (college_id, name, latitude, longitude) VALUES (?, ?, ?, ?) RETURNING id",
            Long.class,
            collegeId, name, lat, lon
        );
    }

    private Long upsertRoute(Long collegeId, Long busId, String name) {
        List<Long> ids = jdbcTemplate.queryForList(
            "SELECT r.id FROM route r JOIN bus b ON b.id = r.bus_id WHERE b.college_id = ? AND r.name = ?",
            Long.class,
            collegeId, name
        );
        if (!ids.isEmpty()) {
            return ids.get(0);
        }
        return jdbcTemplate.queryForObject(
            "INSERT INTO route (bus_id, name, active) VALUES (?, ?, true) RETURNING id",
            Long.class,
            busId, name
        );
    }

    private void upsertRouteStop(
        Long routeId,
        Long stopId,
        Trip.TripType tripType,
        int order,
        LocalTime morning,
        LocalTime evening
    ) {
        jdbcTemplate.update(
            "INSERT INTO route_stop (route_id, stop_id, trip_type, sequence_order, morning_time, evening_time) " +
            "VALUES (?, ?, ?, ?, ?, ?) " +
            "ON CONFLICT (route_id, trip_type, sequence_order) DO UPDATE SET " +
            "stop_id = EXCLUDED.stop_id, morning_time = EXCLUDED.morning_time, evening_time = EXCLUDED.evening_time",
            routeId, stopId, tripType.name(), order, Time.valueOf(morning), Time.valueOf(evening)
        );
    }

    private Path resolveCsvPath(String csvArg) {
        if (csvArg != null && !csvArg.isBlank()) {
            return Path.of(csvArg);
        }
        Path inRepo = Path.of("scripts/seed/example-routes.csv");
        if (Files.exists(inRepo)) {
            return inRepo;
        }
        Path fromBackend = Path.of("../scripts/seed/example-routes.csv");
        return Files.exists(fromBackend) ? fromBackend : null;
    }
}