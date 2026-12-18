package com.bronzera.mybus.trip;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

public interface TripRepository extends JpaRepository<Trip, Long> {

    Optional<Trip> findByRouteIdAndStatus(Long routeId, Trip.TripStatus status);

    Optional<Trip> findByDriverIdAndStatus(Long driverId, Trip.TripStatus status);

    List<Trip> findByStatus(Trip.TripStatus status);

    long countByStatus(Trip.TripStatus status);

    @Query("SELECT t FROM Trip t JOIN FETCH t.route r JOIN FETCH r.bus WHERE t.status = :status")
    List<Trip> findByStatusWithRouteAndBus(@Param("status") Trip.TripStatus status);

    @Query("SELECT t FROM Trip t " +
            "JOIN FETCH t.route r " +
            "JOIN FETCH r.bus b " +
            "LEFT JOIN FETCH t.driver " +
            "WHERE b.college.id = :collegeId AND t.status = :status")
    List<Trip> findByCollegeIdAndStatusWithDetails(
            @Param("collegeId") Long collegeId,
            @Param("status") Trip.TripStatus status);

    @Query(value = "SELECT t FROM Trip t " +
            "JOIN FETCH t.route r " +
            "JOIN FETCH r.bus b " +
            "LEFT JOIN FETCH t.driver " +
            "WHERE b.college.id = :collegeId " +
            "AND (:routeId IS NULL OR r.id = :routeId) " +
            "AND t.startedAt >= :from " +
            "AND t.startedAt < :to",
            countQuery = "SELECT COUNT(t) FROM Trip t " +
            "JOIN t.route r " +
            "JOIN r.bus b " +
            "WHERE b.college.id = :collegeId " +
            "AND (:routeId IS NULL OR r.id = :routeId) " +
            "AND t.startedAt >= :from " +
            "AND t.startedAt < :to")
    Page<Trip> findHistoryByCollege(
            @Param("collegeId") Long collegeId,
            @Param("routeId") Long routeId,
            @Param("from") OffsetDateTime from,
            @Param("to") OffsetDateTime to,
            Pageable pageable);

    boolean existsByRouteIdAndTripTypeAndStartedAtBetween(
        Long routeId,
        Trip.TripType tripType,
        OffsetDateTime start,
        OffsetDateTime end
    );
}
