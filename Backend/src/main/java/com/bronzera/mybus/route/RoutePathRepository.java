package com.bronzera.mybus.route;

import com.bronzera.mybus.trip.Trip;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface RoutePathRepository extends JpaRepository<RoutePath, Long> {
    Optional<RoutePath> findByRouteIdAndTripType(Long routeId, Trip.TripType tripType);
}