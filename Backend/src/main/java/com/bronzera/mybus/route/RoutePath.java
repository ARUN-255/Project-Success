package com.bronzera.mybus.route;

import com.bronzera.mybus.trip.Trip;
import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "route_path")
public class RoutePath {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "route_id", nullable = false)
    private Route route;

    @Enumerated(EnumType.STRING)
    @Column(name = "trip_type", nullable = false, length = 20)
    private Trip.TripType tripType;

    @Column(name = "path_polyline", columnDefinition = "TEXT")
    private String pathPolyline;

    @Column(name = "path_length_m")
    private Integer pathLengthM;

    @Column(name = "path_generated_at")
    private OffsetDateTime pathGeneratedAt;

    public Long getId() {
        return id;
    }

    public Route getRoute() {
        return route;
    }

    public void setRoute(Route route) {
        this.route = route;
    }

    public Trip.TripType getTripType() {
        return tripType;
    }

    public void setTripType(Trip.TripType tripType) {
        this.tripType = tripType;
    }

    public String getPathPolyline() {
        return pathPolyline;
    }

    public void setPathPolyline(String pathPolyline) {
        this.pathPolyline = pathPolyline;
    }

    public Integer getPathLengthM() {
        return pathLengthM;
    }

    public void setPathLengthM(Integer pathLengthM) {
        this.pathLengthM = pathLengthM;
    }

    public OffsetDateTime getPathGeneratedAt() {
        return pathGeneratedAt;
    }

    public void setPathGeneratedAt(OffsetDateTime pathGeneratedAt) {
        this.pathGeneratedAt = pathGeneratedAt;
    }
}