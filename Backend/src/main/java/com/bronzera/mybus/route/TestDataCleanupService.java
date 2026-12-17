package com.bronzera.mybus.route;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
@Profile("seed")
public class TestDataCleanupService {

    private static final Logger log = LoggerFactory.getLogger(TestDataCleanupService.class);
    static final String DEMO_COLLEGE_NAME = "Demo College";

    private final JdbcTemplate jdbcTemplate;

    public TestDataCleanupService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public record CollegeCounts(
        Long collegeId,
        String collegeName,
        long buses,
        long routes,
        long drivers,
        long students,
        long trips,
        long locations,
        long requests,
        long admins,
        boolean hasRecentActivity
    ) {}

    public record CleanupResult(
        boolean dryRun,
        List<CollegeCounts> processed,
        List<String> notFound,
        List<String> refused
    ) {}

    @Transactional
    public CleanupResult cleanup(
        List<String> collegeNames,
        boolean confirm,
        boolean force,
        boolean includeDemo
    ) {
        List<CollegeCounts> processed = new ArrayList<>();
        List<String> notFound = new ArrayList<>();
        List<String> refused = new ArrayList<>();

        for (String rawName : collegeNames) {
            String name = rawName == null ? "" : rawName.trim();
            if (name.isEmpty()) {
                continue;
            }

            List<Long> ids = jdbcTemplate.queryForList(
                "SELECT id FROM college WHERE name = ?",
                Long.class,
                name
            );
            if (ids.isEmpty()) {
                log.warn("[CLEANUP] College not found: {}", name);
                notFound.add(name);
                continue;
            }

            Long collegeId = ids.get(0);
            CollegeCounts counts = inspectCollege(collegeId, name);

            if (DEMO_COLLEGE_NAME.equalsIgnoreCase(name) && !includeDemo) {
                String msg = "Refused '" + name + "': pass --include-demo to allow deleting Demo College.";
                log.warn("[CLEANUP] {}", msg);
                refused.add(msg);
                continue;
            }

            if (counts.hasRecentActivity() && !force) {
                String msg = "Refused '" + name + "': activity detected in the last 7 days (pass --force to override).";
                log.warn("[CLEANUP] {}", msg);
                refused.add(msg);
                continue;
            }

            log.info(
                "[CLEANUP] {} college='{}' (id={}): buses={}, routes={}, drivers={}, students={}, trips={}, locations={}, requests={}, admins={}",
                confirm ? "DELETING" : "DRY-RUN would delete",
                name, collegeId,
                counts.buses(), counts.routes(), counts.drivers(), counts.students(),
                counts.trips(), counts.locations(), counts.requests(), counts.admins()
            );

            if (confirm) {
                deleteCollegeData(collegeId);
            }
            processed.add(counts);
        }

        if (!confirm) {
            log.info("[CLEANUP] Dry run complete. Nothing was deleted. Re-run with --confirm to delete.");
        }

        return new CleanupResult(!confirm, processed, notFound, refused);
    }

    private CollegeCounts inspectCollege(Long collegeId, String collegeName) {
        long buses = count("SELECT COUNT(*) FROM bus WHERE college_id = ?", collegeId);
        long routes = count(
            "SELECT COUNT(*) FROM route r JOIN bus b ON b.id = r.bus_id WHERE b.college_id = ?",
            collegeId
        );
        long drivers = count("SELECT COUNT(*) FROM driver WHERE college_id = ?", collegeId);
        long students = count("SELECT COUNT(*) FROM student WHERE college_id = ?", collegeId);
        long trips = count(
            "SELECT COUNT(*) FROM trip t JOIN route r ON r.id = t.route_id JOIN bus b ON b.id = r.bus_id WHERE b.college_id = ?",
            collegeId
        );
        long locations = count(
            "SELECT COUNT(*) FROM location_ping lp JOIN trip t ON t.id = lp.trip_id " +
            "JOIN route r ON r.id = t.route_id JOIN bus b ON b.id = r.bus_id WHERE b.college_id = ?",
            collegeId
        );
        long requests = count(
            "SELECT COUNT(*) FROM bus_request br JOIN route r ON r.id = br.route_id " +
            "JOIN bus b ON b.id = r.bus_id WHERE b.college_id = ?",
            collegeId
        );
        long admins = count("SELECT COUNT(*) FROM admin WHERE college_id = ?", collegeId);

        long recentTrips = count(
            "SELECT COUNT(*) FROM trip t JOIN route r ON r.id = t.route_id JOIN bus b ON b.id = r.bus_id " +
            "WHERE b.college_id = ? AND t.started_at >= NOW() - INTERVAL '7 days'",
            collegeId
        );
        long recentPings = count(
            "SELECT COUNT(*) FROM location_ping lp JOIN trip t ON t.id = lp.trip_id " +
            "JOIN route r ON r.id = t.route_id JOIN bus b ON b.id = r.bus_id " +
            "WHERE b.college_id = ? AND lp.recorded_at >= NOW() - INTERVAL '7 days'",
            collegeId
        );
        long recentRequests = count(
            "SELECT COUNT(*) FROM bus_request br JOIN route r ON r.id = br.route_id " +
            "JOIN bus b ON b.id = r.bus_id WHERE b.college_id = ? AND br.created_at >= NOW() - INTERVAL '7 days'",
            collegeId
        );

        boolean hasRecentActivity = (recentTrips + recentPings + recentRequests) > 0;
        return new CollegeCounts(
            collegeId, collegeName, buses, routes, drivers, students, trips, locations, requests, admins, hasRecentActivity
        );
    }

    private void deleteCollegeData(Long collegeId) {
        String routeSubquery = "SELECT r.id FROM route r JOIN bus b ON b.id = r.bus_id WHERE b.college_id = ?";
        String tripSubquery = "SELECT t.id FROM trip t WHERE t.route_id IN (" + routeSubquery + ")";
        String studentSubquery = "SELECT s.id FROM student s WHERE s.college_id = ?";
        String stopSubquery = "SELECT st.id FROM stop st WHERE st.college_id = ?";

        jdbcTemplate.update("DELETE FROM location_ping WHERE trip_id IN (" + tripSubquery + ")", collegeId);
        jdbcTemplate.update(
            "DELETE FROM stop_arrival WHERE trip_id IN (" + tripSubquery + ") OR stop_id IN (" + stopSubquery + ")",
            collegeId, collegeId
        );
        jdbcTemplate.update(
            "DELETE FROM bus_request WHERE route_id IN (" + routeSubquery + ") OR student_id IN (" + studentSubquery + ")",
            collegeId, collegeId
        );
        jdbcTemplate.update("DELETE FROM alert WHERE route_id IN (" + routeSubquery + ")", collegeId);
        jdbcTemplate.update("DELETE FROM trip WHERE route_id IN (" + routeSubquery + ")", collegeId);
        jdbcTemplate.update(
            "DELETE FROM student_route_pref WHERE route_id IN (" + routeSubquery + ") OR student_id IN (" + studentSubquery + ") OR stop_id IN (" + stopSubquery + ")",
            collegeId, collegeId, collegeId
        );
        jdbcTemplate.update("DELETE FROM route_path WHERE route_id IN (" + routeSubquery + ")", collegeId);
        jdbcTemplate.update("DELETE FROM route_stop WHERE route_id IN (" + routeSubquery + ")", collegeId);
        jdbcTemplate.update("DELETE FROM run_schedule WHERE route_id IN (" + routeSubquery + ")", collegeId);
        jdbcTemplate.update("DELETE FROM route WHERE bus_id IN (SELECT id FROM bus WHERE college_id = ?)", collegeId);
        jdbcTemplate.update("DELETE FROM bus WHERE college_id = ?", collegeId);
        jdbcTemplate.update("DELETE FROM stop WHERE college_id = ?", collegeId);
        jdbcTemplate.update("DELETE FROM driver WHERE college_id = ?", collegeId);
        jdbcTemplate.update("DELETE FROM student WHERE college_id = ?", collegeId);
        jdbcTemplate.update("DELETE FROM admin WHERE college_id = ?", collegeId);
        jdbcTemplate.update("DELETE FROM college WHERE id = ?", collegeId);
    }

    private long count(String sql, Long collegeId) {
        Long value = jdbcTemplate.queryForObject(sql, Long.class, collegeId);
        return value != null ? value : 0L;
    }
}
