package com.bronzera.mybus;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class MyBusApplicationTests extends IntegrationTestBase {

    @Test
    void contextLoadsAndAppliesAllFlywayMigrations() {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE success = true AND version IS NOT NULL",
                Integer.class
        );
        assertEquals(7, count);
    }
}
