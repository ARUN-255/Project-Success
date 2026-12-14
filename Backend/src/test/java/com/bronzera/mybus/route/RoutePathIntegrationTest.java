package com.bronzera.mybus.route;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import org.junit.jupiter.api.Test;

import java.time.LocalTime;

import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RoutePathIntegrationTest extends IntegrationTestBase {

    @Test
    void getRoutePath_returnsGeneratedPathForTripType() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@test.edu", false);
        Long studentId = testData.createStudent(collegeId, "REG1", true);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stop1 = testData.createStop(collegeId, "Stop 1", 13.00, 80.00);
        Long stop2 = testData.createStop(collegeId, "Stop 2", 13.01, 80.01);
        testData.addRouteStop(routeId, stop1, Trip.TripType.MORNING, 1, LocalTime.of(7, 30), LocalTime.of(16, 30));
        testData.addRouteStop(routeId, stop2, Trip.TripType.MORNING, 2, LocalTime.of(7, 45), LocalTime.of(16, 45));

        when(routingClient.maxWaypoints()).thenReturn(50);
        when(routingClient.getDrivingPath(anyList())).thenAnswer(inv -> inv.getArgument(0));

        mockMvc.perform(post("/api/v1/admin/routes/{routeId}/path/generate", routeId)
                        .param("trip", "MORNING")
                        .header("Authorization", "Bearer " + testData.adminToken(adminId, collegeId)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/routes/{routeId}/path", routeId)
                        .param("trip", "MORNING")
                        .header("Authorization", "Bearer " + testData.studentToken(studentId, collegeId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.routeId").value(routeId))
                .andExpect(jsonPath("$.tripType").value("MORNING"))
                .andExpect(jsonPath("$.polyline").isNotEmpty())
                .andExpect(jsonPath("$.stops[0].distanceAlongM").value(0))
                .andExpect(jsonPath("$.stops[1].stopId").value(stop2));
    }

    @Test
    void adminGeneratePath_enforcesHourlyRateLimit() throws Exception {
        Long collegeId = testData.createCollege("Test College", "test.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@test.edu", false);
        Long busId = testData.createBus(collegeId, "12");
        Long routeId = testData.createRoute(busId, "Route 12");
        Long stop1 = testData.createStop(collegeId, "Stop 1", 13.00, 80.00);
        Long stop2 = testData.createStop(collegeId, "Stop 2", 13.01, 80.01);
        testData.addRouteStop(routeId, stop1, Trip.TripType.MORNING, 1, LocalTime.of(7, 30), LocalTime.of(16, 30));
        testData.addRouteStop(routeId, stop2, Trip.TripType.MORNING, 2, LocalTime.of(7, 45), LocalTime.of(16, 45));

        when(routingClient.maxWaypoints()).thenReturn(50);
        when(routingClient.getDrivingPath(anyList())).thenAnswer(inv -> inv.getArgument(0));

        String adminJwt = testData.adminToken(adminId, collegeId);
        for (int i = 0; i < 10; i++) {
            mockMvc.perform(post("/api/v1/admin/routes/{routeId}/path/generate", routeId)
                            .param("trip", "MORNING")
                            .header("Authorization", "Bearer " + adminJwt))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/api/v1/admin/routes/{routeId}/path/generate", routeId)
                        .param("trip", "MORNING")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isTooManyRequests());
    }
}
