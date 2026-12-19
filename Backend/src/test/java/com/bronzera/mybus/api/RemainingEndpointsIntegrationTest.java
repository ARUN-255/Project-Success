package com.bronzera.mybus.api;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RemainingEndpointsIntegrationTest extends IntegrationTestBase {

    @Test
    void bugReportsSubmitAndOwnerList() throws Exception {
        Long col = testData.createCollege("Bug College", "bug.edu");
        Long student = testData.createStudent(col, "REG-BUG-1", false);
        Long owner = testData.createAdmin(null, "owner@bronzeralabs.com", true);
        Long admin = testData.createAdmin(col, "admin@bug.edu", false);

        mockMvc.perform(post("/api/v1/bug-reports")
                        .header("Authorization", "Bearer " + testData.studentToken(student, col))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"appName\":\"My College Bus\",\"description\":\"Map flickers\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.description").value("Map flickers"));

        mockMvc.perform(get("/api/v1/bug-reports")
                        .header("Authorization", "Bearer " + testData.ownerToken(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].appName").value("My College Bus"));

        mockMvc.perform(get("/api/v1/bug-reports")
                        .header("Authorization", "Bearer " + testData.adminToken(admin, col)))
                .andExpect(status().isForbidden());
    }

    @Test
    void collegeEndpointsRequireOwnerForCreation() throws Exception {
        Long col = testData.createCollege("Col A", "cola.edu");
        Long owner = testData.createAdmin(null, "owner2@bronzeralabs.com", true);
        Long admin = testData.createAdmin(col, "admin@cola.edu", false);

        mockMvc.perform(post("/api/v1/colleges")
                        .header("Authorization", "Bearer " + testData.ownerToken(owner))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Col B\",\"emailDomain\":\"colb.edu\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.emailDomain").value("colb.edu"));

        mockMvc.perform(post("/api/v1/colleges")
                        .header("Authorization", "Bearer " + testData.adminToken(admin, col))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Col C\",\"emailDomain\":\"colc.edu\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/colleges"))
                .andExpect(status().isOk());
    }

    @Test
    void busesAndDriversCrudAndTenantIsolation() throws Exception {
        Long colA = testData.createCollege("College A", "a.edu");
        Long colB = testData.createCollege("College B", "b.edu");
        Long adminA = testData.createAdmin(colA, "admin@a.edu", false);
        String tokenA = testData.adminToken(adminA, colA);

        Long busB = testData.createBus(colB, "B1");
        Long driverB = testData.createDriver(colB, "drv-b", "drv@b.edu", "dev-b");
        Long studentB = testData.createStudent(colB, "REG-B-1", false);

        // Create own bus & driver in college A
        mockMvc.perform(post("/api/v1/buses")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"busNumber\":\"A1\",\"registrationNumber\":\"TN01A1\",\"busType\":\"AC\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.busNumber").value("A1"));

        mockMvc.perform(post("/api/v1/drivers")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"drv@a.edu\",\"name\":\"Driver A\",\"loginId\":\"drv-a\",\"password\":\"Pass1234!\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.loginId").value("drv-a"));

        // Tenant isolation: admin A cannot mutate college B resources
        mockMvc.perform(patch("/api/v1/buses/" + busB + "/active?active=false")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/drivers/" + driverB + "/active?active=false")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/drivers/" + driverB + "/reset-password")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newPassword\":\"NewPass123!\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/students/" + studentB + "/active?active=false")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());
    }

    @Test
    void uploadPresignEnforcesTypeSizeAndHourlyRateLimit() throws Exception {
        Long col = testData.createCollege("Upload College", "up.edu");
        Long admin = testData.createAdmin(col, "admin@up.edu", false);
        String token = testData.adminToken(admin, col);

        // Disallowed content type
        mockMvc.perform(post("/api/v1/uploads/bus-photo")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contentType\":\"application/pdf\",\"sizeBytes\":1024}"))
                .andExpect(status().isBadRequest());

        // Exceeds 5 MB size limit
        mockMvc.perform(post("/api/v1/uploads/bus-photo")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contentType\":\"image/jpeg\",\"sizeBytes\":6291456}"))
                .andExpect(status().isBadRequest());

        // Pre-fill rate limit counter at 20 for this user, next call must return 429
        redisTemplate.opsForValue().set("upload:rate:" + admin, "20");
        mockMvc.perform(post("/api/v1/uploads/bus-photo")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contentType\":\"image/png\",\"sizeBytes\":2048}"))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void scheduleBulkWithNoteAndRequestOncePerStudentPerTrip() throws Exception {
        Long colA = testData.createCollege("Sched A", "sa.edu");
        Long colB = testData.createCollege("Sched B", "sb.edu");
        Long adminA = testData.createAdmin(colA, "admin@sa.edu", false);
        String tokenA = testData.adminToken(adminA, colA);

        Long busA = testData.createBus(colA, "SA1");
        Long routeA = testData.createRoute(busA, "Route SA1");
        Long busB = testData.createBus(colB, "SB1");
        Long routeB = testData.createRoute(busB, "Route SB1");
        Long studentA = testData.createStudent(colA, "REG-SA-1", true);
        String studentToken = testData.studentToken(studentA, colA);

        // Bulk upsert schedule with holiday note
        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeIds\":[" + routeA + "],\"days\":[{\"runDate\":\"2026-12-25\",\"running\":false,\"note\":\"Holiday\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUpserts").value(1));

        // Admin A cannot bulk-upsert schedule for college B route
        mockMvc.perform(post("/api/v1/schedules/bulk")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeIds\":[" + routeB + "],\"days\":[{\"runDate\":\"2026-12-25\",\"running\":false}]}"))
                .andExpect(status().isForbidden());

        Long stopA = testData.createStop(colA, "Main Gate", 13.08, 80.27);
        testData.addStudentRoutePref(studentA, routeA, stopA, com.bronzera.mybus.trip.Trip.TripType.MORNING);
        testData.createSchedule(routeA, java.time.LocalDate.now(testClock),
                java.time.LocalTime.of(7, 30), java.time.LocalTime.of(9, 0), null, null, true);

        // Student bus request succeeds once, duplicate same day/trip rejected with 409
        mockMvc.perform(post("/api/v1/requests")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":" + routeA + ",\"tripType\":\"MORNING\"}"))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/requests")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"routeId\":" + routeA + ",\"tripType\":\"MORNING\"}"))
                .andExpect(status().isConflict());
    }
}
