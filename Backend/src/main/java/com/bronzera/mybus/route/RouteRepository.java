package com.bronzera.mybus.route;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface RouteRepository extends JpaRepository<Route, Long> {
    List<Route> findByBusCollegeIdAndActiveTrue(Long collegeId);
    List<Route> findByBusCollegeId(Long collegeId);
    List<Route> findByBusIdAndActiveTrue(Long busId);
}