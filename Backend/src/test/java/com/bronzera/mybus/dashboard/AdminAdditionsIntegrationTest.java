package com.bronzera.mybus.dashboard;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminAdditionsIntegrationTest extends IntegrationTestBase {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private MeterRegistry meterRegistry;

    @Test
    void studentsSearch_matchesRegNoOrName_caseInsensitive_withDepartmentFilter() throws Exception {
        Long c1 = testData.createCollege("Search College", "search.edu");
        Long c2 = testData.createCollege("Other Search College", "othersearch.edu");
        Long adminId = testData.createAdmin(c1, "admin@search.edu", false);
        Long otherAdminId = testData.createAdmin(c2, "admin@othersearch.edu", false);
        String adminToken = testData.adminToken(adminId, c1);
        String otherAdminToken = testData.adminToken(otherAdminId, c2);

        testData.createStudent(c1, "23CSE001", false);
        jdbcTemplate.update(
                "UPDATE student SET name = 'Arun Kumar', department = 'CSE' WHERE reg_no = '23CSE001'");
        testData.createStudent(c1, "23ECE002", false);
        jdbcTemplate.update(
                "UPDATE student SET name = 'Aruna Devi', department = 'ECE' WHERE reg_no = '23ECE002'");
        testData.createStudent(c1, "23CSE003", false);
        jdbcTemplate.update(
                "UPDATE student SET name = 'Karthik Raj', department = 'CSE' WHERE reg_no = '23CSE003'");

        // Search by name across departments
        mockMvc.perform(get("/api/v1/students?q=arun&page=0&size=10")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.totalElements").value(2));

        // Combined with department filter
        mockMvc.perform(get("/api/v1/students?q=arun&department=CSE&page=0&size=10")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].regNo").value("23CSE001"));

        // Search by regNo fragment (case-insensitive)
        mockMvc.perform(get("/api/v1/students?q=ece002&page=0&size=10")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].name").value("Aruna Devi"));

        // Other college admin gets no records from c1
        mockMvc.perform(get("/api/v1/students?q=arun&page=0&size=10")
                        .header("Authorization", "Bearer " + otherAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.totalElements").value(0));
    }

    @Test
    void schedulesBulk_upsertsWithNote_enforcesCollegeAccess_andMax62Days() throws Exception {
        Long c1 = testData.createCollege("Bulk College", "bulk.edu");
        Long c2 = testData.createCollege("Other Bulk College", "otherbulk.edu");
        Long bus1 = testData.createBus(c1, "BK1");
        Long bus2 = testData.createBus(c1, "BK2");
        Long route1 = testData.createRoute(bus1, "Bulk Route 1");
        testData.createRoute(bus2, "Bulk Route 2");

        Long adminId = testData.createAdmin(c1, "admin@bulk.edu", false);
        Long otherAdminId = testData.createAdmin(c2, "admin@otherbulk.edu", false);
        Long ownerId = testData.createAdmin(null, "owner@bulk.edu", true);

        String adminToken = testData.adminToken(adminId, c1);
        String otherAdminToken = testData.adminToken(otherAdminId, c2);
        String ownerToken = testData.ownerToken(ownerId);

        LocalDate d1 = LocalDate.now(testClock).plusDays(1);
        LocalDate d2 = LocalDate.now(testClock).plusDays(2);

        String bulkPayload = """
                {
                  "routeIds": null,
                  "days": [
                    {
                      "runDate": "%s",
                      "morningStart": "06:30",
                      "morningEnd": "09:30",
                      "eveningStart": "15:00",
                      "eveningEnd": "18:30",
                      "running": true
                    },
                    {
                      "runDate": "%s",
                      "running": false,
                      "note": "Pongal Holiday"
                    }
                  ]
                }
                """.formatted(d1, d2);

        // Other college admin attempting explicit route from c1 -> 403
        String foreignRoutePayload = """
                {
                  "routeIds": [%d],
                  "days": [{ "runDate": "%s", "running": false, "note": "Nope" }]
                }
                """.formatted(route1, d2);
        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + otherAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(foreignRoutePayload))
                .andExpect(status().isForbidden());

        // OWNER without collegeId -> 400
        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bulkPayload))
                .andExpect(status().isBadRequest());

        // ADMIN bulk upsert across all active routes (null routeIds)
        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bulkPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.routesWritten").value(2))
                .andExpect(jsonPath("$.daysWritten").value(2))
                .andExpect(jsonPath("$.totalUpserts").value(4));

        // GET /schedules returns note
        mockMvc.perform(get("/api/v1/schedules?routeId={r}&start={f}&end={t}", route1, d1, d2)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[1].running").value(false))
                .andExpect(jsonPath("$[1].note").value("Pongal Holiday"));

        // Max 62 days -> 400
        String tooManyDays = IntStream.range(0, 63)
                .mapToObj(i -> """
                        {"runDate":"%s","running":false}
                        """.formatted(d1.plusDays(i)))
                .collect(Collectors.joining(","));
        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeIds\":[%d],\"days\":[%s]}".formatted(route1, tooManyDays)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void dashboardLive_computesStatuses_recordsTimer_andEnforcesCollegeAccess() throws Exception {
        Long c1 = testData.createCollege("Dash College", "dash.edu");
        Long c2 = testData.createCollege("Other Dash College", "otherdash.edu");
        Long adminId = testData.createAdmin(c1, "admin@dash.edu", false);
        Long otherAdminId = testData.createAdmin(c2, "admin@otherdash.edu", false);
        Long ownerId = testData.createAdmin(null, "owner@dash.edu", true);
        Long driver1 = testData.createDriver(c1, "drv_run", "drv_run@dash.edu", "dev1");
        Long driver2 = testData.createDriver(c1, "drv_lost", "drv_lost@dash.edu", "dev2");

        String adminToken = testData.adminToken(adminId, c1);
        String otherAdminToken = testData.adminToken(otherAdminId, c2);
        String ownerToken = testData.ownerToken(ownerId);

        LocalDate today = LocalDate.now(testClock);
        LocalTime now = LocalTime.now(testClock);
        OffsetDateTime nowTs = OffsetDateTime.now(testClock);

        // Route 1: RUNNING (fresh ping 5s ago)
        Long rRun = testData.createRoute(testData.createBus(c1, "D1"), "A Running Route");
        testData.createSchedule(rRun, today, now.minusMinutes(30), now.plusMinutes(30), null, null, true);
        Long tripRun = testData.createRunningTrip(rRun, driver1, Trip.TripType.MORNING, nowTs.minusMinutes(10));
        jdbcTemplate.update(
                "INSERT INTO location_ping (trip_id, recorded_at, latitude, longitude, speed, source) VALUES (?, ?, 13.08, 80.27, 32.5, 'DRIVER')",
                tripRun, Timestamp.from(nowTs.minusSeconds(5).toInstant()));

        // Route 2: SIGNAL_LOST (stale ping 45s ago)
        Long rLost = testData.createRoute(testData.createBus(c1, "D2"), "B Lost Route");
        testData.createSchedule(rLost, today, now.minusMinutes(30), now.plusMinutes(30), null, null, true);
        Long tripLost = testData.createRunningTrip(rLost, driver2, Trip.TripType.MORNING, nowTs.minusMinutes(10));
        jdbcTemplate.update(
                "INSERT INTO location_ping (trip_id, recorded_at, latitude, longitude, speed, source) VALUES (?, ?, 13.09, 80.28, 0.0, 'DRIVER')",
                tripLost, Timestamp.from(nowTs.minusSeconds(45).toInstant()));

        // Route 3: NOT_STARTED_LATE
        Long rLate = testData.createRoute(testData.createBus(c1, "D3"), "C Late Route");
        testData.createSchedule(rLate, today, now.minusMinutes(20), now.plusMinutes(40), null, null, true);

        // Route 4: SCHEDULED
        Long rSched = testData.createRoute(testData.createBus(c1, "D4"), "D Scheduled Route");
        testData.createSchedule(rSched, today, now.plusMinutes(30), now.plusMinutes(90), null, null, true);

        // Route 5: NOT_RUNNING_TODAY
        Long rOff = testData.createRoute(testData.createBus(c1, "D5"), "E Off Route");
        testData.createSchedule(rOff, today, null, null, null, null, false);

        // 1 unresolved alert
        jdbcTemplate.update(
                "INSERT INTO alert (alert_type, route_id, alert_date, trip_type, resolved) VALUES ('MISSED_START', ?, ?, 'MORNING', false)",
                rLate, java.sql.Date.valueOf(today));

        // Other college admin asking for c1 -> 403
        mockMvc.perform(get("/api/v1/dashboard/live?collegeId={c}", c1)
                        .header("Authorization", "Bearer " + otherAdminToken))
                .andExpect(status().isForbidden());

        // Owner without collegeId -> 400
        mockMvc.perform(get("/api/v1/dashboard/live")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isBadRequest());

        // Admin gets live overview with all 5 statuses
        mockMvc.perform(get("/api/v1/dashboard/live")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.running").value(1))
                .andExpect(jsonPath("$.summary.signalLost").value(1))
                .andExpect(jsonPath("$.summary.notStartedLate").value(1))
                .andExpect(jsonPath("$.summary.scheduled").value(1))
                .andExpect(jsonPath("$.summary.notRunningToday").value(1))
                .andExpect(jsonPath("$.summary.openAlerts").value(1))
                .andExpect(jsonPath("$.routes", hasSize(5)))
                .andExpect(jsonPath("$.routes[0].status").value("RUNNING"))
                .andExpect(jsonPath("$.routes[0].latestPing.stale").value(false))
                .andExpect(jsonPath("$.routes[1].status").value("SIGNAL_LOST"))
                .andExpect(jsonPath("$.routes[1].latestPing.stale").value(true))
                .andExpect(jsonPath("$.routes[2].status").value("NOT_STARTED_LATE"))
                .andExpect(jsonPath("$.routes[3].status").value("SCHEDULED"))
                .andExpect(jsonPath("$.routes[4].status").value("NOT_RUNNING_TODAY"));

        assertNotNull(meterRegistry.find("mybus.dashboard.live").timer());
    }

    @Test
    void tripHistory_filtersPaginatesComputesDuration_andEnforcesAccess() throws Exception {
        Long c1 = testData.createCollege("History College", "hist.edu");
        Long c2 = testData.createCollege("Other History College", "otherhist.edu");
        Long adminId = testData.createAdmin(c1, "admin@hist.edu", false);
        Long otherAdminId = testData.createAdmin(c2, "admin@otherhist.edu", false);
        Long driverId = testData.createDriver(c1, "drv_h", "drv_h@hist.edu", "devh");
        Long studentId = testData.createStudent(c1, "HREG1", false);

        String adminToken = testData.adminToken(adminId, c1);
        String otherAdminToken = testData.adminToken(otherAdminId, c2);
        String driverToken = testData.driverToken(driverId, c1, "devh");
        String studentToken = testData.studentToken(studentId, c1);

        Long route1 = testData.createRoute(testData.createBus(c1, "H1"), "Hist Route 1");
        OffsetDateTime start = OffsetDateTime.now(testClock).withOffsetSameInstant(ZoneOffset.UTC).minusHours(2);
        OffsetDateTime end = start.plusMinutes(42);
        jdbcTemplate.update(
                "INSERT INTO trip (route_id, driver_id, trip_type, status, started_at, ended_at, ended_by) VALUES (?, ?, 'MORNING', 'ENDED', ?, ?, 'DRIVER')",
                route1, driverId, Timestamp.from(start.toInstant()), Timestamp.from(end.toInstant()));

        // Student and driver -> 403
        mockMvc.perform(get("/api/v1/trips/history")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/trips/history")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isForbidden());

        // Other college admin passing c1 routeId -> 403
        mockMvc.perform(get("/api/v1/trips/history?routeId={r}", route1)
                        .header("Authorization", "Bearer " + otherAdminToken))
                .andExpect(status().isForbidden());

        // size > 100 -> 400
        mockMvc.perform(get("/api/v1/trips/history?size=101")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());

        // Admin reads trip history
        mockMvc.perform(get("/api/v1/trips/history?routeId={r}&page=0&size=20", route1)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].routeName").value("Hist Route 1"))
                .andExpect(jsonPath("$.content[0].busNumber").value("H1"))
                .andExpect(jsonPath("$.content[0].endedBy").value("DRIVER"))
                .andExpect(jsonPath("$.content[0].durationMinutes").value(42));
    }
}
