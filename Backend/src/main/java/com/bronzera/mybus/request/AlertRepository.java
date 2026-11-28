package com.bronzera.mybus.request;

import com.bronzera.mybus.trip.Trip;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface AlertRepository extends JpaRepository<Alert, Long> {

    List<Alert> findByResolvedFalseOrderByCreatedAtDesc();

    @Query("SELECT a FROM Alert a WHERE a.route.bus.college.id = :collegeId AND a.resolved = false ORDER BY a.createdAt DESC")
    List<Alert> findUnresolvedByCollege(@Param("collegeId") Long collegeId);

    boolean existsByRouteIdAndAlertTypeAndAlertDateAndTripType(
        Long routeId,
        Alert.AlertType alertType,
        LocalDate alertDate,
        Trip.TripType tripType
    );

    Optional<Alert> findByRouteIdAndAlertTypeAndAlertDateAndTripType(
        Long routeId,
        Alert.AlertType alertType,
        LocalDate alertDate,
        Trip.TripType tripType
    );
}