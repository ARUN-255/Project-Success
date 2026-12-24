package com.bronzera.mybus.config;

import com.bronzera.mybus.bus.BusImportService;
import com.bronzera.mybus.driver.DriverImportService;
import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ImportRateLimitsIntegrationTest extends IntegrationTestBase {

    @Autowired
    private BusImportService busImportService;

    @Autowired
    private DriverImportService driverImportService;

    @Autowired
    private StringRedisTemplate redisTemplate;

    @Test
    void importRateLimits_setCountAndPositiveTtlAtomically() {
        Long adminId = 999111L;
        String busKey = "import:bus:rate:" + adminId;
        String driverKey = "import:driver:rate:" + adminId;
        redisTemplate.delete(busKey);
        redisTemplate.delete(driverKey);

        MockMultipartFile empty = new MockMultipartFile("file", "empty.csv", "text/csv", new byte[0]);
        assertThrows(ResponseStatusException.class, () -> busImportService.processCsv(adminId, 1L, empty, true));
        assertThrows(ResponseStatusException.class, () -> driverImportService.processCsv(adminId, 1L, empty, true));

        assertEquals("1", redisTemplate.opsForValue().get(busKey));
        assertEquals("1", redisTemplate.opsForValue().get(driverKey));
        Long busTtl = redisTemplate.getExpire(busKey, TimeUnit.SECONDS);
        Long driverTtl = redisTemplate.getExpire(driverKey, TimeUnit.SECONDS);
        assertNotNull(busTtl);
        assertNotNull(driverTtl);
        assertTrue(busTtl > 0 && busTtl <= 3600, "Expected positive TTL for bus import rate limit, got " + busTtl);
        assertTrue(driverTtl > 0 && driverTtl <= 3600, "Expected positive TTL for driver import rate limit, got " + driverTtl);

        // Smoke-check non-empty dryRun doesn't break normal parsing
        MockMultipartFile busCsv = new MockMultipartFile(
                "file", "buses.csv", "text/csv",
                "bus_number,registration_number,bus_type\n".getBytes(StandardCharsets.UTF_8)
        );
        Long collegeId = testData.createCollege("Import RL College", "importrl.edu");
        busImportService.processCsv(adminId, collegeId, busCsv, true);
        assertEquals("2", redisTemplate.opsForValue().get(busKey));
    }
}
