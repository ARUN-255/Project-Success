package com.bronzera.mybus.support;

import com.bronzera.mybus.auth.JwtService;
import com.bronzera.mybus.trip.Trip;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;

@Component
public class TestDataHelper {

    private final JdbcTemplate jdbc;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;

    public TestDataHelper(JdbcTemplate jdbc, JwtService jwtService, PasswordEncoder passwordEncoder) {
        this.jdbc = jdbc;
        this.jwtService = jwtService;
        this.passwordEncoder = passwordEncoder;
    }

    public Long createCollege(String name, String emailDomain) {
        return jdbc.queryForObject(
                "INSERT INTO college (name, email_domain) VALUES (?, ?) RETURNING id",
                Long.class, name, emailDomain
        );
    }

    public Long createAdmin(Long collegeId, String email, boolean isOwner) {
        return jdbc.queryForObject(
                "INSERT INTO admin (college_id, email, password_hash, is_owner, active) " +
                "VALUES (?, ?, ?, ?, true) RETURNING id",
                Long.class, collegeId, email, passwordEncoder.encode("AdminPass123!"), isOwner
        );
    }

    public Long createDriver(Long collegeId, String loginId, String email, String deviceId) {
        return jdbc.queryForObject(
                "INSERT INTO driver (college_id, login_id, email, name, password_hash, dob, must_change_password, active_device_id, active) " +
                "VALUES (?, ?, ?, ?, ?, ?, false, ?, true) RETURNING id",
                Long.class,
                collegeId, loginId, email, "Driver " + loginId,
                passwordEncoder.encode("DriverPass123!"),
                Date.valueOf(LocalDate.of(1990, 1, 1)),
                deviceId
        );
    }

    public Long createStudent(Long collegeId, String regNo, boolean shareLocationAllowed) {
        return jdbc.queryForObject(
                "INSERT INTO student (college_id, reg_no, name, address, department, year, dob, share_location_allowed, active) " +
                "VALUES (?, ?, ?, 'Campus', 'CSE', 2, ?, ?, true) RETURNING id",
                Long.class,
                collegeId, regNo, "Student " + regNo,
                Date.valueOf(LocalDate.of(2004, 5, 10)),
                shareLocationAllowed
        );
    }

    public Long createBus(Long collegeId, String busNumber) {
        return jdbc.queryForObject(
                "INSERT INTO bus (college_id, bus_number, registration_number, bus_type, active) " +
                "VALUES (?, ?, ?, 'NON_AC', true) RETURNING id",
                Long.class, collegeId, busNumber, "TN01" + busNumber
        );
    }

    public Long createRoute(Long busId, String name) {
        return jdbc.queryForObject(
                "INSERT INTO route (bus_id, name, active) VALUES (?, ?, true) RETURNING id",
                Long.class, busId, name
        );
    }

    public Long createStop(Long collegeId, String name, double lat, double lon) {
        return jdbc.queryForObject(
                "INSERT INTO stop (college_id, name, latitude, longitude) VALUES (?, ?, ?, ?) RETURNING id",
                Long.class, collegeId, name, lat, lon
        );
    }

    public void addRouteStop(
            Long routeId,
            Long stopId,
            Trip.TripType tripType,
            int seq,
            LocalTime morningTime,
            LocalTime eveningTime
    ) {
        jdbc.update(
                "INSERT INTO route_stop (route_id, stop_id, trip_type, sequence_order, morning_time, evening_time) " +
                "VALUES (?, ?, ?, ?, ?, ?)",
                routeId, stopId, tripType.name(), seq,
                Time.valueOf(morningTime), Time.valueOf(eveningTime)
        );
    }

    public void createSchedule(
            Long routeId,
            LocalDate runDate,
            LocalTime morningStart,
            LocalTime morningEnd,
            LocalTime eveningStart,
            LocalTime eveningEnd,
            boolean running
    ) {
        jdbc.update(
                "INSERT INTO run_schedule (route_id, run_date, morning_start, morning_end, evening_start, evening_end, is_running) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                routeId,
                Date.valueOf(runDate),
                morningStart != null ? Time.valueOf(morningStart) : null,
                morningEnd != null ? Time.valueOf(morningEnd) : null,
                eveningStart != null ? Time.valueOf(eveningStart) : null,
                eveningEnd != null ? Time.valueOf(eveningEnd) : null,
                running
        );
    }

    public void addStudentRoutePref(Long studentId, Long routeId, Long stopId, Trip.TripType tripType) {
        jdbc.update(
                "INSERT INTO student_route_pref (student_id, route_id, stop_id, trip_type, updated_at) " +
                "VALUES (?, ?, ?, ?, NOW())",
                studentId, routeId, stopId, tripType.name()
        );
    }

    public Long createRunningTrip(Long routeId, Long driverId, Trip.TripType tripType, OffsetDateTime startedAt) {
        return jdbc.queryForObject(
                "INSERT INTO trip (route_id, driver_id, trip_type, status, started_at) " +
                "VALUES (?, ?, ?, 'RUNNING', ?) RETURNING id",
                Long.class, routeId, driverId, tripType.name(), Timestamp.from(startedAt.toInstant())
        );
    }

    public String driverToken(Long driverId, Long collegeId, String deviceId) {
        return jwtService.generateToken(driverId, "DRIVER", collegeId, deviceId);
    }

    public String studentToken(Long studentId, Long collegeId) {
        return jwtService.generateToken(studentId, "STUDENT", collegeId);
    }

    public String adminToken(Long adminId, Long collegeId) {
        return jwtService.generateToken(adminId, "ADMIN", collegeId);
    }

    public String ownerToken(Long ownerId) {
        return jwtService.generateToken(ownerId, "OWNER", null);
    }
}
