package com.bronzera.mybus;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

class MyBusApplicationTests extends IntegrationTestBase {

    private static final Path MIGRATIONS_DIR = Path.of("src/main/resources/db/migration");
    private static final Pattern VERSIONED_MIGRATION = Pattern.compile("^V(\\d+)__.+\\.sql$");

    @Test
    void allFlywayMigrationsSucceededAndMatchLatestVersion() throws IOException {
        Integer failedCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version IS NOT NULL AND success = false",
                Integer.class
        );
        assertThat(failedCount)
                .as("No versioned Flyway migration should have failed")
                .isZero();

        Integer appliedCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version IS NOT NULL AND success = true",
                Integer.class
        );
        assertThat(appliedCount)
                .as("At least one versioned Flyway migration should be applied")
                .isPositive();

        int latestAppliedVersion = jdbcTemplate.queryForList(
                        "SELECT version FROM flyway_schema_history WHERE version IS NOT NULL AND success = true",
                        String.class
                ).stream()
                .mapToInt(Integer::parseInt)
                .max()
                .orElseThrow(() -> new AssertionError("No successful versioned Flyway migrations found"));

        int highestMigrationFileVersion;
        try (Stream<Path> files = Files.list(MIGRATIONS_DIR)) {
            highestMigrationFileVersion = files
                    .map(path -> path.getFileName().toString())
                    .map(VERSIONED_MIGRATION::matcher)
                    .filter(Matcher::matches)
                    .map(matcher -> Integer.parseInt(matcher.group(1)))
                    .max(Comparator.naturalOrder())
                    .orElseThrow(() -> new AssertionError("No V*.sql migrations found in " + MIGRATIONS_DIR));
        }

        assertThat(latestAppliedVersion)
                .as("Latest applied Flyway version should match highest V*.sql file in %s", MIGRATIONS_DIR)
                .isEqualTo(highestMigrationFileVersion);
    }
}
