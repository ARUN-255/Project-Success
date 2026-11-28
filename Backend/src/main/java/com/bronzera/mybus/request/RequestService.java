package com.bronzera.mybus.request;

import com.bronzera.mybus.route.Route;
import com.bronzera.mybus.route.RouteRepository;
import com.bronzera.mybus.student.Student;
import com.bronzera.mybus.student.StudentRepository;
import com.bronzera.mybus.trip.Trip;
import com.bronzera.mybus.trip.TripRepository;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class RequestService {

    private final RequestRepository requestRepository;
    private final AlertRepository alertRepository;
    private final StudentRepository studentRepository;
    private final RouteRepository routeRepository;
    private final TripRepository tripRepository;
    private final Clock clock;

    public RequestService(
        RequestRepository requestRepository,
        AlertRepository alertRepository,
        StudentRepository studentRepository,
        RouteRepository routeRepository,
        TripRepository tripRepository,
        Clock clock
    ) {
        this.requestRepository = requestRepository;
        this.alertRepository = alertRepository;
        this.studentRepository = studentRepository;
        this.routeRepository = routeRepository;
        this.tripRepository = tripRepository;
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

        LocalDate today = LocalDate.now(clock);
        if (requestRepository.existsByStudentIdAndRouteIdAndRequestDateAndTripType(studentId, routeId, today, tripType)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Already requested for this trip today");
        }

        Trip runningTrip = tripRepository.findByRouteIdAndStatus(routeId, Trip.TripStatus.RUNNING).orElse(null);

        BusRequest req = new BusRequest();
        req.setStudent(student);
        req.setRoute(route);
        req.setTrip(runningTrip);
        req.setRequestDate(today);
        req.setTripType(tripType);

        BusRequest saved;
        try {
            saved = requestRepository.saveAndFlush(req);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Already requested for this trip today");
        }

        long count = requestRepository.countByRouteIdAndRequestDateAndTripType(routeId, today, tripType);
        return RequestResponse.from(saved, count);
    }

    @Transactional(readOnly = true)
    public long getRouteCount(Long routeId, LocalDate date, Trip.TripType tripType) {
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
    public List<AlertResponse> listUnresolvedAlerts() {
        return alertRepository.findByResolvedFalseOrderByCreatedAtDesc().stream()
                .map(AlertResponse::from)
                .toList();
    }

    @Transactional
    public AlertResponse resolveAlert(Long alertId) {
        Alert alert = alertRepository.findById(alertId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Alert not found"));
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
        boolean resolved,
        OffsetDateTime createdAt
    ) {
        public static AlertResponse from(Alert a) {
            return new AlertResponse(
                a.getId(),
                a.getAlertType(),
                a.getRoute().getId(),
                a.getTrip() != null ? a.getTrip().getId() : null,
                a.getAlertDate(),
                a.getTripType(),
                a.isResolved(),
                a.getCreatedAt()
            );
        }
    }
}