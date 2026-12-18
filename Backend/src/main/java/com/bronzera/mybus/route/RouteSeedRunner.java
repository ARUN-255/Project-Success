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
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
@Profile("seed")
public class RouteSeedRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(RouteSeedRunner.class);
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final double RETIME_SPEED_MPS = 25_000.0 / 3600.0;
    private static final int STOP_PAUSE_SECONDS = 30;
    private static final Pattern NOW_PLUS_PATTERN = Pattern.compile("^now\\+(\\d+)m$", Pattern.CASE_INSENSITIVE);

    private final JdbcTemplate jdbcTemplate;
    private final RoutePathService routePathService;
    private final RouteService routeService;
    private final PasswordEncoder passwordEncoder;
    private final TestDataCleanupService cleanupService;

    public RouteSeedRunner(
        JdbcTemplate jdbcTemplate,
        RoutePathService routePathService,
        RouteService routeService,
        PasswordEncoder passwordEncoder,
        TestDataCleanupService cleanupService
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.routePathService = routePathService;
        this.routeService = routeService;
        this.passwordEncoder = passwordEncoder;
        this.cleanupService = cleanupService;
    }

    @Override
    public void run(String... args) throws Exception {
        String csvArg = null;
        boolean generatePaths = false;
        boolean retimeDemo = false;
        String startArg = "now+2m";
        boolean cleanupTestData = false;
        String collegesArg = "";
        boolean confirmCleanup = false;
        boolean forceCleanup = false;
        boolean includeDemo = false;

        for (String arg : args) {
            if (arg.startsWith("--csv=")) {
                csvArg = arg.substring("--csv=".length());
            } else if ("--generate-paths".equals(arg)) {
                generatePaths = true;
            } else if ("--retime-demo".equals(arg)) {
                retimeDemo = true;
            } else if (arg.startsWith("--start=")) {
                startArg = arg.substring("--start=".length());
            } else if ("--cleanup-test-data".equals(arg)) {
                cleanupTestData = true;
            } else if (arg.startsWith("--colleges=")) {
                collegesArg = arg.substring("--colleges=".length());
            } else if ("--confirm".equals(arg)) {
                confirmCleanup = true;
            } else if ("--force".equals(arg)) {
                forceCleanup = true;
            } else if ("--include-demo".equals(arg)) {
                includeDemo = true;
            }
        }

        if (cleanupTestData) {
            List<String> collegeNames = List.of(collegesArg.split(",")).stream()
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
            if (collegeNames.isEmpty()) {
                log.error("[CLEANUP] Provide at least one college name via --colleges=\"Name 1,Name 2\"");
                return;
            }
            cleanupService.cleanup(collegeNames, confirmCleanup, forceCleanup, includeDemo);
            return;
        }

        ensureDemoCollegeAndUsers();

        Path csvPath = resolveCsvPath(csvArg);
        if (csvPath != null && Files.exists(csvPath)) {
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
        } else if (!retimeDemo) {
            log.warn("No seed CSV found; skipping route import.");
        }

        ensureDemoStudentRoutePrefs();

        if (retimeDemo) {
            LocalTime startTime = parseStartTime(startArg, LocalTime.now(IST));
            retimeDemoRoutes(startTime);
        }
    }

    static LocalTime parseStartTime(String startArg, LocalTime now) {
        if (startArg == null || startArg.isBlank()) {
            return now.plusMinutes(2).withSecond(0).withNano(0);
        }
        String trimmed = startArg.trim();
        Matcher m = NOW_PLUS_PATTERN.matcher(trimmed);
        if (m.matches()) {
            long mins = Long.parseLong(m.group(1));
            return now.plusMinutes(mins).withSecond(0).withNano(0);
        }
        return LocalTime.parse(trimmed).withSecond(0).withNano(0);
    }

    static LocalTime[] computeRetimedStops(LocalTime startTime, List<Integer> distancesM) {
        LocalTime[] times = new LocalTime[distancesM.size()];
        if (distancesM.isEmpty()) {
            return times;
        }
        times[0] = startTime;
        int prevDist = distancesM.get(0) != null ? distancesM.get(0) : 0;
        for (int i = 1; i < distancesM.size(); i++) {
            int curDist = distancesM.get(i) != null ? distancesM.get(i) : prevDist;
            int deltaM = Math.max(0, curDist - prevDist);
            long travelSeconds = Math.round(deltaM / RETIME_SPEED_MPS) + STOP_PAUSE_SECONDS;
            times[i] = times[i - 1].plusSeconds(travelSeconds);
            prevDist = curDist;
        }
        return times;
    }

    private void retimeDemoRoutes(LocalTime startTime) {
        List<Long> demoRouteIds = jdbcTemplate.queryForList(
            "SELECT r.id FROM route r " +
            "JOIN bus b ON b.id = r.bus_id " +
            "JOIN college c ON c.id = b.college_id " +
            "WHERE c.name = 'Demo College' ORDER BY r.id",
            Long.class
        );

        LocalDate today = LocalDate.now(IST);

        for (Long routeId : demoRouteIds) {
            LocalTime morningEnd = startTime.plusMinutes(60);
            LocalTime eveningEnd = startTime.plusMinutes(60);

            for (Trip.TripType tripType : List.of(Trip.TripType.MORNING, Trip.TripType.EVENING)) {
                var rows = jdbcTemplate.queryForList(
                    "SELECT id, distance_along_path_m FROM route_stop " +
                    "WHERE route_id = ? AND trip_type = ? ORDER BY sequence_order ASC",
                    routeId, tripType.name()
                );
                if (rows.isEmpty()) {
                    continue;
                }

                List<Integer> distances = rows.stream()
                        .map(r -> r.get("distance_along_path_m") != null ? ((Number) r.get("distance_along_path_m")).intValue() : 0)
                        .toList();
                LocalTime[] newTimes = computeRetimedStops(startTime, distances);

                String col = tripType == Trip.TripType.EVENING ? "evening_time" : "morning_time";
                for (int i = 0; i < rows.size(); i++) {
                    Long rsId = ((Number) rows.get(i).get("id")).longValue();
                    jdbcTemplate.update(
                        "UPDATE route_stop SET " + col + " = ? WHERE id = ?",
                        Time.valueOf(newTimes[i]), rsId
                    );
                }

                LocalTime lastTime = newTimes[newTimes.length - 1];
                if (tripType == Trip.TripType.MORNING) {
                    morningEnd = lastTime.plusMinutes(60);
                } else {
                    eveningEnd = lastTime.plusMinutes(60);
                }
                log.info("Retimed DEMO route {} {} ({} stops): {} -> {}", routeId, tripType, rows.size(), startTime, lastTime);
            }

            LocalTime windowStart = startTime.minusMinutes(5);
            jdbcTemplate.update(
                "INSERT INTO run_schedule (route_id, run_date, morning_start, morning_end, evening_start, evening_end, is_running) " +
                "VALUES (?, ?, ?, ?, ?, ?, true) " +
                "ON CONFLICT (route_id, run_date) DO UPDATE SET " +
                "morning_start = EXCLUDED.morning_start, morning_end = EXCLUDED.morning_end, " +
                "evening_start = EXCLUDED.evening_start, evening_end = EXCLUDED.evening_end, is_running = true",
                routeId, Date.valueOf(today),
                Time.valueOf(windowStart), Time.valueOf(morningEnd),
                Time.valueOf(windowStart), Time.valueOf(eveningEnd)
            );
            routeService.evictRouteStopsCache(routeId);
        }
        log.info("Retime complete for {} DEMO route(s) starting at {}", demoRouteIds.size(), startTime);
    }

    private void ensureDemoCollegeAndUsers() {
        Long demoCollegeId = upsertCollege("DEMO");

        // Temporary: allow Gmail sign-in on Demo College for simulator testing; revert to 'demo.edu' before launch.
        jdbcTemplate.update("UPDATE college SET email_domain = 'gmail.com' WHERE id = ?", demoCollegeId);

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

    private void ensureDemoStudentRoutePrefs() {
        List<Long> studentIds = jdbcTemplate.queryForList(
            "SELECT s.id FROM student s JOIN college c ON c.id = s.college_id " +
            "WHERE c.name = 'Demo College' AND s.reg_no = 'DEMO001'",
            Long.class
        );
        List<Long> routeIds = jdbcTemplate.queryForList(
            "SELECT r.id FROM route r JOIN bus b ON b.id = r.bus_id JOIN college c ON c.id = b.college_id " +
            "WHERE c.name = 'Demo College' AND r.name = 'Demo North Loop'",
            Long.class
        );
        List<Long> stopIds = jdbcTemplate.queryForList(
            "SELECT st.id FROM stop st JOIN college c ON c.id = st.college_id " +
            "WHERE c.name = 'Demo College' AND st.name = 'Ambattur OT'",
            Long.class
        );
        if (studentIds.isEmpty() || routeIds.isEmpty() || stopIds.isEmpty()) {
            return;
        }
        Long studentId = studentIds.get(0);
        Long routeId = routeIds.get(0);
        Long stopId = stopIds.get(0);

        for (String tripType : List.of("MORNING", "EVENING")) {
            jdbcTemplate.update(
                "INSERT INTO student_route_pref (student_id, route_id, stop_id, trip_type, updated_at) " +
                "VALUES (?, ?, ?, ?, NOW()) " +
                "ON CONFLICT (student_id, trip_type) DO NOTHING",
                studentId, routeId, stopId, tripType
            );
        }
    }

    private Long upsertCollege(String code) {
        String name = "DEMO".equalsIgnoreCase(code) ? "Demo College" : code;
        // Temporary 'gmail.com' for DEMO testing; revert to 'demo.edu' before launch.
        String domain = "DEMO".equalsIgnoreCase(code) ? "gmail.com" : code.toLowerCase() + ".edu";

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