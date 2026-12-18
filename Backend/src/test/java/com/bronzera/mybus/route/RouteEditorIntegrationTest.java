package com.bronzera.mybus.route;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.LocalTime;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RouteEditorIntegrationTest extends IntegrationTestBase {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private Long createRouteWithStops(Long busId, String name, Long s1, Long s2) {
        Long routeId = testData.createRoute(busId, name);
        testData.addRouteStop(routeId, s1, Trip.TripType.MORNING, 1, LocalTime.of(7, 0), LocalTime.of(16, 0));
        testData.addRouteStop(routeId, s2, Trip.TripType.MORNING, 2, LocalTime.of(7, 30), LocalTime.of(15, 30));
        testData.addRouteStop(routeId, s2, Trip.TripType.EVENING, 1, LocalTime.of(7, 30), LocalTime.of(15, 30));
        testData.addRouteStop(routeId, s1, Trip.TripType.EVENING, 2, LocalTime.of(7, 0), LocalTime.of(16, 0));
        jdbcTemplate.update(
                "UPDATE route_stop SET distance_along_path_m = sequence_order * 1000 WHERE route_id = ?",
                routeId);
        jdbcTemplate.update(
                "INSERT INTO route_path (route_id, trip_type, path_polyline, path_length_m, path_generated_at) VALUES (?, 'MORNING', 'abc', 5000, NOW())",
                routeId);
        jdbcTemplate.update(
                "INSERT INTO route_path (route_id, trip_type, path_polyline, path_length_m, path_generated_at) VALUES (?, 'EVENING', 'def', 5000, NOW())",
                routeId);
        return routeId;
    }

    @Test
    void replaceStops_validatesCollegeAccess_ownerAllowed_otherAdminForbidden() throws Exception {
        Long c1 = testData.createCollege("College A", "a.edu");
        Long c2 = testData.createCollege("College B", "b.edu");
        Long bus = testData.createBus(c1, "B1");
        Long s1 = testData.createStop(c1, "Stop 1", 12.90, 80.10);
        Long s2 = testData.createStop(c1, "Stop 2", 12.91, 80.11);
        Long s3 = testData.createStop(c1, "Stop 3", 12.92, 80.12);
        Long routeId = createRouteWithStops(bus, "Route A", s1, s2);

        Long otherAdminId = testData.createAdmin(c2, "other@b.edu", false);
        Long ownerId = testData.createAdmin(null, "owner@test.edu", true);
        String otherAdminToken = testData.adminToken(otherAdminId, c2);
        String ownerToken = testData.ownerToken(ownerId);

        String payload = """
                {
                  "tripType": "MORNING",
                  "stops": [
                    { "stopId": %d, "time": "07:10" },
                    { "stopId": %d, "time": "07:40" }
                  ]
                }
                """.formatted(s1, s3);

        mockMvc.perform(put("/api/v1/routes/{id}/stops", routeId)
                        .header("Authorization", "Bearer " + otherAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/routes/{id}/stops", routeId)
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.routeId").value(routeId))
                .andExpect(jsonPath("$.tripType").value("MORNING"))
                .andExpect(jsonPath("$.stops", hasSize(2)));
    }

    @Test
    void replaceStops_rejectsRunningTrip_andStrictTimeOrder() throws Exception {
        Long c1 = testData.createCollege("College Lock", "lock.edu");
        Long bus = testData.createBus(c1, "B2");
        Long s1 = testData.createStop(c1, "S1", 12.90, 80.10);
        Long s2 = testData.createStop(c1, "S2", 12.91, 80.11);
        Long routeId = createRouteWithStops(bus, "Route Lock", s1, s2);
        Long adminId = testData.createAdmin(c1, "admin@lock.edu", false);
        String adminToken = testData.adminToken(adminId, c1);

        // Non-increasing times -> 400
        mockMvc.perform(put("/api/v1/routes/{id}/stops", routeId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "tripType": "MORNING",
                                  "stops": [
                                    { "stopId": %d, "time": "08:00" },
                                    { "stopId": %d, "time": "07:45" }
                                  ]
                                }
                                """.formatted(s1, s2)))
                .andExpect(status().isBadRequest());

        // Insert RUNNING trip -> 409
        jdbcTemplate.update(
                "INSERT INTO trip (route_id, trip_type, status, started_at) VALUES (?, ?, 'RUNNING', NOW())",
                routeId, Trip.TripType.MORNING.name());

        mockMvc.perform(put("/api/v1/routes/{id}/stops", routeId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "tripType": "MORNING",
                                  "stops": [
                                    { "stopId": %d, "time": "07:10" },
                                    { "stopId": %d, "time": "07:45" }
                                  ]
                                }
                                """.formatted(s1, s2)))
                .andExpect(status().isConflict());
    }

    @Test
    void replaceStops_cleansRemovedStudentPrefs_andInvalidatesOnlyEditedTripPath() throws Exception {
        Long c1 = testData.createCollege("College Pref", "pref.edu");
        Long bus = testData.createBus(c1, "B3");
        Long s1 = testData.createStop(c1, "Start", 12.90, 80.10);
        Long s2 = testData.createStop(c1, "Removed Stop", 12.91, 80.11);
        Long s3 = testData.createStop(c1, "End", 12.92, 80.12);
        Long routeId = createRouteWithStops(bus, "Route Pref", s1, s2);
        Long adminId = testData.createAdmin(c1, "admin@pref.edu", false);
        String adminToken = testData.adminToken(adminId, c1);

        Long student1 = testData.createStudent(c1, "REG1", false);
        Long student2 = testData.createStudent(c1, "REG2", false);
        testData.addStudentRoutePref(student1, routeId, s2, Trip.TripType.MORNING);
        testData.addStudentRoutePref(student2, routeId, s1, Trip.TripType.MORNING);

        mockMvc.perform(put("/api/v1/routes/{id}/stops", routeId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "tripType": "MORNING",
                                  "stops": [
                                    { "stopId": %d, "time": "07:10" },
                                    { "stopId": %d, "time": "07:45" }
                                  ]
                                }
                                """.formatted(s1, s3)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.affectedStudents").value(1));

        Integer morningPaths = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM route_path WHERE route_id = ? AND trip_type = 'MORNING'",
                Integer.class, routeId);
        Integer eveningPaths = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM route_path WHERE route_id = ? AND trip_type = 'EVENING'",
                Integer.class, routeId);
        assertEquals(0, morningPaths);
        assertEquals(1, eveningPaths);

        Integer remainingPrefs = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM student_route_pref WHERE route_id = ? AND trip_type = 'MORNING'",
                Integer.class, routeId);
        assertEquals(1, remainingPrefs);

        Integer nullDistances = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM route_stop WHERE route_id = ? AND trip_type = 'MORNING' AND distance_along_path_m IS NULL",
                Integer.class, routeId);
        assertEquals(2, nullDistances);

        LocalTime morningTime = jdbcTemplate.queryForObject(
                "SELECT morning_time FROM route_stop WHERE route_id = ? AND trip_type = 'MORNING' AND sequence_order = 1",
                LocalTime.class, routeId);
        assertEquals(LocalTime.of(7, 10), morningTime);
    }

    @Test
    void patchRoute_andIncludeInactive_andMoveAndDeleteStop() throws Exception {
        Long c1 = testData.createCollege("College Ops", "ops.edu");
        Long bus = testData.createBus(c1, "B4");
        Long s1 = testData.createStop(c1, "Alpha", 12.90, 80.10);
        Long s2 = testData.createStop(c1, "Beta", 12.91, 80.11);
        Long unusedStop = testData.createStop(c1, "Unused", 12.95, 80.15);
        Long routeId = createRouteWithStops(bus, "Route Ops", s1, s2);
        Long adminId = testData.createAdmin(c1, "admin@ops.edu", false);
        String adminToken = testData.adminToken(adminId, c1);

        // Deactivate route
        mockMvc.perform(patch("/api/v1/routes/{id}", routeId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Route Ops Renamed\",\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Route Ops Renamed"))
                .andExpect(jsonPath("$.active").value(false));

        // Admin default hides inactive; includeInactive=true returns it
        mockMvc.perform(get("/api/v1/routes")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        mockMvc.perform(get("/api/v1/routes?includeInactive=true")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].name").value("Route Ops Renamed"));

        // Move stop -> invalidates route_path rows and clears distance_along_path_m
        mockMvc.perform(patch("/api/v1/routes/stops/{id}", s1)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Alpha Moved\",\"latitude\":12.905,\"longitude\":80.105}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Alpha Moved"));

        Integer remainingPaths = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM route_path WHERE route_id = ?", Integer.class, routeId);
        assertEquals(0, remainingPaths);

        Integer nonNullDistances = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM route_stop WHERE route_id = ? AND distance_along_path_m IS NOT NULL",
                Integer.class, routeId);
        assertEquals(0, nonNullDistances);

        // Delete used stop -> 409 naming route
        mockMvc.perform(delete("/api/v1/routes/stops/{id}", s1)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("Route Ops Renamed")));

        // Delete unused stop -> 204
        mockMvc.perform(delete("/api/v1/routes/stops/{id}", unusedStop)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());
    }

    @Test
    void replaceStops_rejectsFewerThanTwoStops_andOtherCollegeStop() throws Exception {
        Long c1 = testData.createCollege("College ValA", "vala.edu");
        Long c2 = testData.createCollege("College ValB", "valb.edu");
        Long bus = testData.createBus(c1, "BV1");
        Long s1 = testData.createStop(c1, "Val Stop 1", 12.90, 80.10);
        Long s2 = testData.createStop(c1, "Val Stop 2", 12.91, 80.11);
        Long foreignStop = testData.createStop(c2, "Foreign Stop", 12.95, 80.15);
        Long routeId = createRouteWithStops(bus, "Route Val", s1, s2);
        Long adminId = testData.createAdmin(c1, "admin@vala.edu", false);
        String adminToken = testData.adminToken(adminId, c1);

        // Fewer than 2 stops -> 400
        mockMvc.perform(put("/api/v1/routes/{id}/stops", routeId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "tripType": "MORNING",
                                  "stops": [
                                    { "stopId": %d, "time": "07:10" }
                                  ]
                                }
                                """.formatted(s1)))
                .andExpect(status().isBadRequest());

        // Stop from another college -> 400
        mockMvc.perform(put("/api/v1/routes/{id}/stops", routeId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "tripType": "MORNING",
                                  "stops": [
                                    { "stopId": %d, "time": "07:10" },
                                    { "stopId": %d, "time": "07:40" }
                                  ]
                                }
                                """.formatted(s1, foreignStop)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void replaceStops_withRegeneratePathTrue_succeedsEvenWhenExternalRouterFails() throws Exception {
        Long c1 = testData.createCollege("College Regen", "regen.edu");
        Long bus = testData.createBus(c1, "BR1");
        Long s1 = testData.createStop(c1, "Regen 1", 12.90, 80.10);
        Long s2 = testData.createStop(c1, "Regen 2", 12.91, 80.11);
        Long routeId = createRouteWithStops(bus, "Route Regen", s1, s2);
        Long adminId = testData.createAdmin(c1, "admin@regen.edu", false);
        String adminToken = testData.adminToken(adminId, c1);

        mockMvc.perform(put("/api/v1/routes/{id}/stops?regeneratePath=true", routeId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "tripType": "MORNING",
                                  "stops": [
                                    { "stopId": %d, "time": "07:15" },
                                    { "stopId": %d, "time": "07:45" }
                                  ]
                                }
                                """.formatted(s1, s2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.routeId").value(routeId))
                .andExpect(jsonPath("$.stops", hasSize(2)));
    }
}
