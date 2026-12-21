package com.bronzera.mybus.trip;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

class TripStartConcurrencyTest extends IntegrationTestBase {

    @Autowired
    private TripRepository tripRepository;

    @Test
    void concurrentStartTrip_createsSingleRunningTripAndReturns409ToLoser() throws Exception {
        Long collegeId = testData.createCollege("Concurrency College", "concurrency.edu");
        Long driver1 = testData.createDriver(collegeId, "drv-c1", "drv-c1@concurrency.edu", "dev-c1");
        Long driver2 = testData.createDriver(collegeId, "drv-c2", "drv-c2@concurrency.edu", "dev-c2");
        Long busId = testData.createBus(collegeId, "99");
        Long routeId = testData.createRoute(busId, "Route 99");
        LocalDate today = LocalDate.now(testClock);
        testData.createSchedule(routeId, today, LocalTime.of(7, 30), LocalTime.of(9, 0), null, null, true);

        String token1 = testData.driverToken(driver1, collegeId, "dev-c1");
        String token2 = testData.driverToken(driver2, collegeId, "dev-c2");
        String body = "{\"routeId\":" + routeId + "}";

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<MvcResult> f1 = pool.submit(() -> {
                ready.countDown();
                start.await(5, TimeUnit.SECONDS);
                return mockMvc.perform(post("/api/v1/trips/start")
                                .header("Authorization", "Bearer " + token1)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                        .andReturn();
            });
            Future<MvcResult> f2 = pool.submit(() -> {
                ready.countDown();
                start.await(5, TimeUnit.SECONDS);
                return mockMvc.perform(post("/api/v1/trips/start")
                                .header("Authorization", "Bearer " + token2)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                        .andReturn();
            });

            ready.await(5, TimeUnit.SECONDS);
            start.countDown();

            int status1 = f1.get(15, TimeUnit.SECONDS).getResponse().getStatus();
            int status2 = f2.get(15, TimeUnit.SECONDS).getResponse().getStatus();
            List<Integer> sorted = List.of(status1, status2).stream().sorted().toList();

            assertEquals(List.of(201, 409), sorted,
                    "Expected exactly one 201 Created and one 409 Conflict, got " + sorted);
            List<Trip> running = tripRepository.findAll().stream()
                    .filter(t -> t.getRoute().getId().equals(routeId) && t.getStatus() == Trip.TripStatus.RUNNING)
                    .toList();
            assertEquals(1, running.size(), "Expected exactly one RUNNING trip for route " + routeId);
        } finally {
            pool.shutdownNow();
        }
    }
}
