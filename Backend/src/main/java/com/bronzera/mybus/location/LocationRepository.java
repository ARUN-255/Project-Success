package com.bronzera.mybus.location;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface LocationRepository extends JpaRepository<LocationPing, Long> {
    Optional<LocationPing> findTopByTripIdOrderByRecordedAtDesc(Long tripId);

    @Query("SELECT p FROM LocationPing p WHERE p.id IN (" +
            "SELECT MAX(p2.id) FROM LocationPing p2 WHERE p2.trip.id IN :tripIds GROUP BY p2.trip.id)")
    List<LocationPing> findLatestByTripIds(@Param("tripIds") Collection<Long> tripIds);

    @Modifying
    @Query("DELETE FROM LocationPing p WHERE p.recordedAt < :cutoff")
    void deleteByRecordedAtBefore(OffsetDateTime cutoff);
}