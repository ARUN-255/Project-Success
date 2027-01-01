package com.bronzera.mybus.schedule;

import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.route.Route;
import com.bronzera.mybus.route.RouteRepository;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Service
public class ScheduleService {
    private final ScheduleRepository scheduleRepository;
    private final RouteRepository routeRepository;

    public ScheduleService(ScheduleRepository scheduleRepository, RouteRepository routeRepository) {
        this.scheduleRepository = scheduleRepository;
        this.routeRepository = routeRepository;
    }

    @Transactional
    public List<RunSchedule> bulkUpsertSchedules(Long routeId, List<ScheduleDayInput> days, AuthUser user) {
        validateDays(days);

        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        user.assertCollegeAccess(route.getBus().getCollege().getId());

        return upsertDaysForRoute(route, days);
    }

    @Transactional
    public BulkScheduleResult bulkUpsertAcrossRoutes(List<Long> routeIds, Long collegeId, List<ScheduleDayInput> days, AuthUser user) {
        validateDays(days);
        List<Route> targetRoutes = resolveTargetRoutes(routeIds, collegeId, user);

        int totalUpserts = 0;
        for (Route route : targetRoutes) {
            totalUpserts += upsertDaysForRoute(route, days).size();
        }
        return new BulkScheduleResult(targetRoutes.size(), days.size(), totalUpserts);
    }

    @Transactional
    public void deleteSchedule(Long routeId, LocalDate date, AuthUser user) {
        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        user.assertCollegeAccess(route.getBus().getCollege().getId());
        scheduleRepository.deleteByRouteIdAndRunDate(routeId, date);
    }

    @Transactional
    public BulkDeleteScheduleResult bulkDeleteAcrossRoutes(List<Long> routeIds, Long collegeId, List<LocalDate> dates, AuthUser user) {
        if (dates == null || dates.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dates list is required");
        }
        if (dates.size() > 62) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot delete more than 62 days at once");
        }
        Set<LocalDate> uniqueDates = new LinkedHashSet<>();
        for (LocalDate date : dates) {
            if (date == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Each entry in dates must be non-null");
            }
            uniqueDates.add(date);
        }

        List<Route> targetRoutes = resolveTargetRoutes(routeIds, collegeId, user);
        if (targetRoutes.isEmpty()) {
            return new BulkDeleteScheduleResult(0, uniqueDates.size(), 0L);
        }
        List<Long> targetRouteIds = targetRoutes.stream().map(Route::getId).toList();
        long rowsDeleted = scheduleRepository.deleteByRouteIdInAndRunDateIn(targetRouteIds, uniqueDates);
        return new BulkDeleteScheduleResult(targetRoutes.size(), uniqueDates.size(), rowsDeleted);
    }

    private List<Route> resolveTargetRoutes(List<Long> routeIds, Long collegeId, AuthUser user) {
        if (routeIds == null || routeIds.isEmpty()) {
            Long targetCollegeId = user.resolveCollege(collegeId);
            return routeRepository.findByBusCollegeIdAndActiveTrue(targetCollegeId);
        }
        Set<Long> uniqueIds = new LinkedHashSet<>(routeIds);
        List<Route> targetRoutes = new ArrayList<>();
        for (Long routeId : uniqueIds) {
            Route route = routeRepository.findById(routeId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found: " + routeId));
            user.assertCollegeAccess(route.getBus().getCollege().getId());
            targetRoutes.add(route);
        }
        return targetRoutes;
    }

    private void validateDays(List<ScheduleDayInput> days) {
        if (days == null || days.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Days list is required");
        }
        if (days.size() > 62) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot upsert more than 62 days at once");
        }
        for (ScheduleDayInput day : days) {
            if (day == null || day.runDate() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Each day must include runDate");
            }
            if ((day.morningStart() == null) != (day.morningEnd() == null)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Both morningStart and morningEnd are required");
            }
            if (day.morningStart() != null && !day.morningStart().isBefore(day.morningEnd())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "morningStart must be before morningEnd");
            }
            if ((day.eveningStart() == null) != (day.eveningEnd() == null)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Both eveningStart and eveningEnd are required");
            }
            if (day.eveningStart() != null && !day.eveningStart().isBefore(day.eveningEnd())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "eveningStart must be before eveningEnd");
            }
            if (day.running() && day.morningStart() == null && day.eveningStart() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one trip window is required when running is true");
            }
            if (day.note() != null && day.note().length() > 100) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Note must be 100 characters or fewer");
            }
        }
    }

    private List<RunSchedule> upsertDaysForRoute(Route route, List<ScheduleDayInput> days) {
        return days.stream().map(day -> {
            RunSchedule schedule = scheduleRepository.findByRouteIdAndRunDate(route.getId(), day.runDate()).orElseGet(() -> {
                RunSchedule s = new RunSchedule();
                s.setRoute(route);
                s.setRunDate(day.runDate());
                return s;
            });

            schedule.setMorningStart(day.morningStart());
            schedule.setMorningEnd(day.morningEnd());
            schedule.setEveningStart(day.eveningStart());
            schedule.setEveningEnd(day.eveningEnd());
            schedule.setRunning(day.running());
            String trimmedNote = (day.note() != null && !day.note().isBlank()) ? day.note().trim() : null;
            schedule.setNote(trimmedNote);
            return scheduleRepository.save(schedule);
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<RunSchedule> listSchedules(Long routeId, LocalDate start, LocalDate end, AuthUser user) {
        if (end.isBefore(start)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "end date must not be before start date");
        }
        Route route = routeRepository.findById(routeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Route not found"));
        user.assertCollegeAccess(route.getBus().getCollege().getId());
        return scheduleRepository.findByRouteIdAndRunDateBetweenOrderByRunDateAsc(routeId, start, end);
    }

    @Transactional(readOnly = true)
    public boolean isInsideActiveWindow(Long routeId, LocalDate date, LocalTime now, String tripType) {
        return scheduleRepository.findByRouteIdAndRunDate(routeId, date).filter(RunSchedule::isRunning).map(s -> {
            if ("MORNING".equals(tripType)) {
                return s.getMorningStart() != null && s.getMorningEnd() != null && !now.isBefore(s.getMorningStart()) && !now.isAfter(s.getMorningEnd());
            }
            if ("EVENING".equals(tripType)) {
                return s.getEveningStart() != null && s.getEveningEnd() != null && !now.isBefore(s.getEveningStart()) && !now.isAfter(s.getEveningEnd());
            }
            return false;
        }).orElse(false);
    }

    public record ScheduleDayInput(
        @NotNull LocalDate runDate,
        LocalTime morningStart,
        LocalTime morningEnd,
        LocalTime eveningStart,
        LocalTime eveningEnd,
        boolean running,
        @Size(max = 100) String note
    ) {
        public ScheduleDayInput(
            LocalDate runDate,
            LocalTime morningStart,
            LocalTime morningEnd,
            LocalTime eveningStart,
            LocalTime eveningEnd,
            boolean running
        ) {
            this(runDate, morningStart, morningEnd, eveningStart, eveningEnd, running, null);
        }
    }

    public record BulkScheduleResult(
        int routesWritten,
        int daysWritten,
        int totalUpserts
    ) {}

    public record BulkDeleteScheduleResult(
        int routesAffected,
        int datesAffected,
        long rowsDeleted
    ) {}

    @Transactional(readOnly = true)
    public Long resolveCollegeIdForRoute(Long routeId) {
        return routeRepository.findById(routeId)
                .map(r -> r.getBus().getCollege().getId())
                .orElse(null);
    }
}
