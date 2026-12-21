package com.bronzera.mybus.location;

import com.bronzera.mybus.support.IntegrationTestBase;
import com.bronzera.mybus.trip.Trip;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.time.OffsetDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LocationStalePingTest extends IntegrationTestBase {

    @Autowired
    private LocationService locationService;

    @Autowired
    private StringRedisTemplate redisTemplate;

    @Autowired
    private MeterRegistry meterRegistry;

    @Test
    void staleClientTime_isRejectedEvenWhenNoPreviousRedisLocationExists() {
        Long collegeId = testData.createCollege("Stale Ping College", "stale.edu");
        Long driverId = testData.createDriver(collegeId, "drv-stale", "drv-stale@stale.edu", "dev-stale");
        Long busId = testData.createBus(collegeId, "77");
        Long routeId = testData.createRoute(busId, "Route 77");
        Long tripId = testData.createRunningTrip(
                routeId,
                driverId,
                Trip.TripType.MORNING,
                OffsetDateTime.now(testClock)
        );

        String liveKey = "trip:" + tripId + ":live";
        redisTemplate.delete(liveKey);
        double before = meterRegistry.counter("mybus.location.pings", "source", "driver", "result", "stale_client_time").count();

        long staleClientTimeMs = testClock.millis() - 20_000L;
        locationService.recordDriverPing(tripId, driverId, 13.0827, 80.2707, 5.0, 10.0, staleClientTimeMs);

        double after = meterRegistry.counter("mybus.location.pings", "source", "driver", "result", "stale_client_time").count();
        assertEquals(before + 1.0, after, "Expected stale_client_time metric to increment on first ping");
        assertTrue(redisTemplate.opsForHash().entries(liveKey).isEmpty(), "Stale first ping must not populate Redis live location");
    }
}
