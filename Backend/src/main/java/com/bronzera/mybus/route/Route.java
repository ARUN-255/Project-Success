package com.bronzera.mybus.route;

import com.bronzera.mybus.bus.Bus;
import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "route")
public class Route {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "bus_id", nullable = false)
    private Bus bus;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "path_polyline", columnDefinition = "TEXT")
    private String pathPolyline;

    @Column(name = "path_length_m")
    private Integer pathLengthM;

    @Column(name = "path_generated_at")
    private OffsetDateTime pathGeneratedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public Long getId() {
        return id;
    }

    public Bus getBus() {
        return bus;
    }

    public void setBus(Bus bus) {
        this.bus = bus;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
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

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}