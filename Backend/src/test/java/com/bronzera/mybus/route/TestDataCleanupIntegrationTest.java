package com.bronzera.mybus.route;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import com.bronzera.mybus.support.IntegrationTestBase;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@ActiveProfiles("seed")
class TestDataCleanupIntegrationTest extends IntegrationTestBase {

    @Autowired
    private TestDataCleanupService cleanupService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private Long seedCollegeWithActivity(String name, boolean recentTrip) {
        Long collegeId = jdbcTemplate.queryForObject(
            "INSERT INTO college (name, email_domain) VALUES (?, ?) RETURNING id",
            Long.class,
            name,
            name.toLowerCase().replaceAll("[^a-z0-9]", "") + ".edu"
        );
        Long busId = jdbcTemplate.queryForObject(
            "INSERT INTO bus (college_id, bus_number, registration_number, bus_type, active) VALUES (?, 'T1', 'TN01T1', 'NON_AC', true) RETURNING id",
            Long.class,
            collegeId
        );
        Long routeId = jdbcTemplate.queryForObject(
            "INSERT INTO route (bus_id, name, active) VALUES (?, 'Test Route', true) RETURNING id",
            Long.class,
            busId
        );
        Long stopId = jdbcTemplate.queryForObject(
            "INSERT INTO stop (college_id, name, latitude, longitude) VALUES (?, 'Test Stop', 13.0, 80.2) RETURNING id",
            Long.class,
            collegeId
        );
        jdbcTemplate.update(
            "INSERT INTO route_stop (route_id, stop_id, trip_type, sequence_order, morning_time, evening_time) VALUES (?, ?, 'MORNING', 1, '07:30', '16:30')",
            routeId, stopId
        );
        Long driverId = jdbcTemplate.queryForObject(
            "INSERT INTO driver (college_id, login_id, email, name, password_hash, dob, active) VALUES (?, ?, ?, 'Test Driver', 'hash', '1990-01-01', true) RETURNING id",
            Long.class,
            collegeId, "drv-" + collegeId, "drv-" + collegeId + "@test.edu"
        );
        Long studentId = jdbcTemplate.queryForObject(
            "INSERT INTO student (college_id, reg_no, name, department, year, dob, active) VALUES (?, 'S1', 'Test Student', 'CSE', 1, '2005-01-01', true) RETURNING id",
            Long.class,
            collegeId
        );
        jdbcTemplate.update(
            "INSERT INTO student_route_pref (student_id, route_id, stop_id, trip_type) VALUES (?, ?, ?, 'MORNING')",
            studentId, routeId, stopId
        );
        String startedSql = recentTrip ? "NOW() - INTERVAL '1 day'" : "NOW() - INTERVAL '30 days'";
        Long tripId = jdbcTemplate.queryForObject(
            "INSERT INTO trip (route_id, driver_id, trip_type, status, started_at) VALUES (?, ?, 'MORNING', 'ENDED', " + startedSql + ") RETURNING id",
            Long.class,
            routeId, driverId
        );
        jdbcTemplate.update(
            "INSERT INTO location_ping (trip_id, recorded_at, latitude, longitude, source) VALUES (?, " + startedSql + ", 13.0, 80.2, 'DRIVER')",
            tripId
        );
        jdbcTemplate.update(
            "INSERT INTO bus_request (student_id, route_id, trip_id, request_date, trip_type, created_at) VALUES (?, ?, ?, CURRENT_DATE - 30, 'MORNING', " + startedSql + ")",
            studentId, routeId, tripId
        );
        return collegeId;
    }

    @Test
    void dryRunCountsEverythingAndDeletesNothing() {
        String name = "Dry Run Test College";
        Long collegeId = seedCollegeWithActivity(name, false);

        TestDataCleanupService.CleanupResult result = cleanupService.cleanup(List.of(name), false, false, false);

        assertThat(result.dryRun()).isTrue();
        assertThat(result.refused()).isEmpty();
        assertThat(result.processed()).hasSize(1);
        TestDataCleanupService.CollegeCounts counts = result.processed().get(0);
        assertThat(counts.buses()).isEqualTo(1);
        assertThat(counts.routes()).isEqualTo(1);
        assertThat(counts.drivers()).isEqualTo(1);
        assertThat(counts.students()).isEqualTo(1);
        assertThat(counts.trips()).isEqualTo(1);
        assertThat(counts.locations()).isEqualTo(1);
        assertThat(counts.requests()).isEqualTo(1);

        Integer remaining = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM college WHERE id = ?", Integer.class, collegeId);
        assertThat(remaining).isEqualTo(1);
    }

    @Test
    void confirmDeletesCollegeAndAllDependentRows() {
        String name = "Delete Me College";
        Long collegeId = seedCollegeWithActivity(name, false);

        TestDataCleanupService.CleanupResult result = cleanupService.cleanup(List.of(name), true, false, false);

        assertThat(result.dryRun()).isFalse();
        assertThat(result.processed()).hasSize(1);
        Integer remaining = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM college WHERE id = ?", Integer.class, collegeId);
        assertThat(remaining).isZero();
    }

    @Test
    void refusesDemoCollegeWithoutIncludeDemoFlag() {
        jdbcTemplate.update(
            "INSERT INTO college (name, email_domain) VALUES ('Demo College', 'demo.edu') ON CONFLICT (name) DO NOTHING"
        );

        TestDataCleanupService.CleanupResult result = cleanupService.cleanup(List.of("Demo College"), true, true, false);

        assertThat(result.processed()).isEmpty();
        assertThat(result.refused()).hasSize(1);
        assertThat(result.refused().get(0)).contains("include-demo");
    }

    @Test
    void refusesRecentActivityWithoutForceFlag() {
        String name = "Active Last Week College";
        Long collegeId = seedCollegeWithActivity(name, true);

        TestDataCleanupService.CleanupResult refused = cleanupService.cleanup(List.of(name), true, false, false);
        assertThat(refused.processed()).isEmpty();
        assertThat(refused.refused()).hasSize(1);
        assertThat(refused.refused().get(0)).contains("force");

        TestDataCleanupService.CleanupResult forced = cleanupService.cleanup(List.of(name), true, true, false);
        assertThat(forced.processed()).hasSize(1);
        Integer remaining = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM college WHERE id = ?", Integer.class, collegeId);
        assertThat(remaining).isZero();
    }
}
