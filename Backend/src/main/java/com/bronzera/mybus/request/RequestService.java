package com.bronzera.mybus.request;

import com.bronzera.mybus.push.PushNotificationService;
import com.bronzera.mybus.route.Route;
import com.bronzera.mybus.route.RouteRepository;
import com.bronzera.mybus.schedule.ScheduleService;
import com.bronzera.mybus.student.Student;
import com.bronzera.mybus.student.StudentRepository;
import com.bronzera.mybus.trip.Trip;
import com.bronzera.mybus.trip.TripRepository;
import com.bronzera.mybus.auth.AuthUser;

import jakarta.persistence.EntityManager;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class RequestService {

    private final RequestRepository requestRepository;
    private final AlertRepository alertRepository;
    private final StudentRepository studentRepository;
    private final RouteRepository routeRepository;
    private final TripRepository tripRepository;
    private final ScheduleService scheduleService;
    private final PushNotificationService pushNotificationService;
    private final EntityManager entityManager;
    private final Clock clock;

    public RequestService(
        RequestRepository requestRepository,
        AlertRepository alertRepository,
        StudentRepository studentRepository,
        RouteRepository routeRepository,
        TripRepository tripRepository,
        ScheduleService scheduleService,
        PushNotificationService pushNotificationService,
        EntityManager entityManager,
        Clock clock
    ) {
        this.requestRepository = requestRepository;
        this.alertRepository = alertRepository;
        this.studentRepository = studentRepository;
        this.routeRepository = routeRepository;
        this.tripRepository = tripRepository;
        this.scheduleService = scheduleService;
        this.pushNotificationService = pushNotificationService;
        this.entityManager = entityManager;
        this.clock = clock;
    }

    @Transactional
    public RequestResponse createRequest(Long studentId, Long routeId, Trip.TripType tripType) {
        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student not found"));
        if (!student.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Student account is inactive");
        }

        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        if (!route.getBus().getCollege().getId().equals(student.getCollege().getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Route belongs to a different college");
        }
        if (!route.isActive() || !route.getBus().isActive()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Route or bus is inactive");
        }

        if (tripRepository.findByRouteIdAndStatus(routeId, Trip.TripStatus.RUNNING).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Bus is already running on this route");
        }

        Number prefCount = (Number) entityManager.createNativeQuery(
                "SELECT COUNT(*) FROM student_route_pref WHERE student_id = :sid AND route_id = :rid AND trip_type = :tt")
                .setParameter("sid", studentId)
                .setParameter("rid", routeId)
                .setParameter("tt", tripType.name())
                .getSingleResult();
        if (prefCount.longValue() == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Route is not in your saved preferences");
        }

        LocalDate today = LocalDate.now(clock);
        LocalTime now = LocalTime.now(clock);
        if (!scheduleService.isInsideActiveWindow(routeId, today, now, tripType.name())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Bus requests are only allowed during the scheduled trip window");
        }

        if (requestRepository.existsByStudentIdAndRouteIdAndRequestDateAndTripType(studentId, routeId, today, tripType)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Already requested for this trip today");
        }

        BusRequest req = new BusRequest();
        req.setStudent(student);
        req.setRoute(route);
        req.setRequestDate(today);
        req.setTripType(tripType);

        BusRequest saved;
        try {
            saved = requestRepository.saveAndFlush(req);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Already requested for this trip today");
        }

        long count = requestRepository.countByRouteIdAndRequestDateAndTripType(routeId, today, tripType);
        boolean newlyCreatedAlert = upsertBusNotRunningAlert(route, today, tripType);
        Long collegeId = route.getBus().getCollege().getId();
        String busNumber = route.getBus().getBusNumber();
        pushNotificationService.notifyAdminsStudentRequest(
            collegeId,
            saved.getId(),
            route.getId(),
            tripType,
            route.getName(),
            student.getName(),
            count
        );
        if (newlyCreatedAlert) {
            pushNotificationService.notifyAdminsBusNotRunning(
                collegeId,
                route.getId(),
                today,
                tripType,
                route.getName(),
                busNumber
            );
        }
        return RequestResponse.from(saved, count);
    }

    private boolean upsertBusNotRunningAlert(Route route, LocalDate day, Trip.TripType tripType) {
    int inserted = entityManager.createNativeQuery(
        "INSERT INTO alert (alert_type, route_id, alert_date, trip_type, request_count) "
      + "VALUES ('BUS_NOT_RUNNING', :rid, :day, :tt, 0) ON CONFLICT DO NOTHING")
        .setParameter("rid", route.getId())
        .setParameter("day", day)
        .setParameter("tt", tripType.name())
        .executeUpdate();

    entityManager.createNativeQuery(
        "UPDATE alert SET request_count = "
      + "(SELECT COUNT(*) FROM bus_request WHERE route_id = :rid AND request_date = :day AND trip_type = :tt), "
      + "resolved = FALSE "
      + "WHERE alert_type = 'BUS_NOT_RUNNING' AND route_id = :rid AND alert_date = :day AND trip_type = :tt")
        .setParameter("rid", route.getId())
        .setParameter("day", day)
        .setParameter("tt", tripType.name())
        .executeUpdate();
    return inserted > 0;
}

    @Transactional(readOnly = true)
    public long getRouteCount(Long routeId, LocalDate date, Trip.TripType tripType, AuthUser user) {
        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        user.assertCollegeAccess(route.getBus().getCollege().getId());
        LocalDate targetDate = date != null ? date : LocalDate.now(clock);
        return requestRepository.countByRouteIdAndRequestDateAndTripType(routeId, targetDate, tripType);
    }

    @Transactional(readOnly = true)
    public List<RequestSummary> listRequestsByCollege(Long collegeId, LocalDate date) {
        LocalDate targetDate = date != null ? date : LocalDate.now(clock);
        return requestRepository.findByCollegeAndDate(collegeId, targetDate).stream()
                .map(RequestSummary::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AlertResponse> listUnresolvedAlerts(Long collegeId) {
        return alertRepository.findUnresolvedByCollege(collegeId).stream()
                .map(AlertResponse::from)
                .toList();
    }

    @Transactional
    public AlertResponse resolveAlert(Long alertId, Long callerCollegeId) {
        Alert alert = alertRepository.findById(alertId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Alert not found"));
        if (callerCollegeId != null && (alert.getRoute() == null
                || !alert.getRoute().getBus().getCollege().getId().equals(callerCollegeId))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot resolve alert for another college");
        }
        alert.setResolved(true);
        return AlertResponse.from(alertRepository.save(alert));
    }

    public record RequestResponse(
        Long id,
        Long studentId,
        Long routeId,
        Long tripId,
        LocalDate requestDate,
        Trip.TripType tripType,
        long routeRequestCount,
        OffsetDateTime createdAt
    ) {
        public static RequestResponse from(BusRequest r, long count) {
            return new RequestResponse(
                r.getId(),
                r.getStudent().getId(),
                r.getRoute().getId(),
                r.getTrip() != null ? r.getTrip().getId() : null,
                r.getRequestDate(),
                r.getTripType(),
                count,
                r.getCreatedAt()
            );
        }
    }

    public record RequestSummary(
        Long id,
        Long studentId,
        String studentName,
        String regNo,
        Long routeId,
        String routeName,
        Trip.TripType tripType,
        LocalDate requestDate,
        OffsetDateTime createdAt
    ) {
        public static RequestSummary from(BusRequest r) {
            return new RequestSummary(
                r.getId(),
                r.getStudent().getId(),
                r.getStudent().getName(),
                r.getStudent().getRegNo(),
                r.getRoute().getId(),
                r.getRoute().getName(),
                r.getTripType(),
                r.getRequestDate(),
                r.getCreatedAt()
            );
        }
    }

    public record AlertResponse(
        Long id,
        Alert.AlertType alertType,
        Long routeId,
        Long tripId,
        LocalDate alertDate,
        Trip.TripType tripType,
        int requestCount,
        boolean resolved,
        OffsetDateTime createdAt
    ) {
        public static AlertResponse from(Alert a) {
            return new AlertResponse(
                a.getId(),
                a.getAlertType(),
                a.getRoute() != null ? a.getRoute().getId() : null,
                a.getTrip() != null ? a.getTrip().getId() : null,
                a.getAlertDate(),
                a.getTripType(),
                a.getRequestCount(),
                a.isResolved(),
                a.getCreatedAt()
            );
        }
    }
}