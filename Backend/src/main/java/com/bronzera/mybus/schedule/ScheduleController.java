package com.bronzera.mybus.schedule;

import com.bronzera.mybus.audit.AdminAuditLogService;
import com.bronzera.mybus.auth.AuthUser;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/v1")
public class ScheduleController {
    private final ScheduleService scheduleService;
    private final AdminAuditLogService auditLogService;

    public ScheduleController(ScheduleService scheduleService, AdminAuditLogService auditLogService){
        this.scheduleService = scheduleService;
        this.auditLogService = auditLogService;
    }

    @GetMapping("/schedules")
    public List<ScheduleResponse> listSchedules(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam Long routeId,
        @RequestParam LocalDate start,
        @RequestParam LocalDate end){
            return scheduleService.listSchedules(routeId, start, end, user).stream().map(ScheduleResponse::from).toList();
    }

    @PostMapping("/schedules")
    public List<ScheduleResponse> upsertSchedules(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody UpsertSchedulesRequest request){
            List<ScheduleResponse> saved = scheduleService.bulkUpsertSchedules(request.routeId(), request.days(), user).stream().map(ScheduleResponse::from).toList();
            auditLogService.record(user.id(), "SCHEDULE_UPSERTED", "ROUTE", request.routeId(), scheduleService.resolveCollegeIdForRoute(request.routeId()), "Upserted " + saved.size() + " schedule day(s) for route " + request.routeId());
            return saved;
    }

    @PostMapping("/schedules/bulk")
    public ScheduleService.BulkScheduleResult bulkUpsertAcrossRoutes(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @Valid @RequestBody BulkUpsertSchedulesRequest request
    ) {
        boolean hasExplicitRoutes = request.routeIds() != null && !request.routeIds().isEmpty();
        Long targetCollegeId = hasExplicitRoutes ? collegeId : user.resolveCollege(collegeId);
        ScheduleService.BulkScheduleResult result = scheduleService.bulkUpsertAcrossRoutes(request.routeIds(), targetCollegeId, request.days(), user);
        Long auditCollegeId = (targetCollegeId != null)
                ? targetCollegeId
                : (hasExplicitRoutes ? scheduleService.resolveCollegeIdForRoute(request.routeIds().get(0)) : user.collegeId());
        auditLogService.record(user.id(), "SCHEDULE_BULK_UPSERTED", "SCHEDULE", null, auditCollegeId, "Bulk upserted " + result.totalUpserts() + " schedule row(s) across " + result.routesWritten() + " route(s)");
        return result;
    }

    @DeleteMapping("/routes/{routeId}/schedule/{date}")
    public ResponseEntity<Void> deleteRouteSchedule(
        @AuthenticationPrincipal AuthUser user,
        @PathVariable Long routeId,
        @PathVariable LocalDate date
    ) {
        Long auditCollegeId = scheduleService.resolveCollegeIdForRoute(routeId);
        scheduleService.deleteSchedule(routeId, date, user);
        auditLogService.record(user.id(), "SCHEDULE_DELETED", "ROUTE", routeId, auditCollegeId, "Cleared schedule for route " + routeId + " on " + date);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/schedules/bulk-delete")
    public ScheduleService.BulkDeleteScheduleResult bulkDeleteAcrossRoutes(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @Valid @RequestBody BulkDeleteSchedulesRequest request
    ) {
        boolean hasExplicitRoutes = request.routeIds() != null && !request.routeIds().isEmpty();
        Long targetCollegeId = hasExplicitRoutes ? collegeId : user.resolveCollege(collegeId);
        ScheduleService.BulkDeleteScheduleResult result = scheduleService.bulkDeleteAcrossRoutes(request.routeIds(), targetCollegeId, request.dates(), user);
        Long auditCollegeId = (targetCollegeId != null)
                ? targetCollegeId
                : (hasExplicitRoutes ? scheduleService.resolveCollegeIdForRoute(request.routeIds().get(0)) : user.collegeId());
        auditLogService.record(user.id(), "SCHEDULE_BULK_DELETED", "SCHEDULE", null, auditCollegeId, "Bulk deleted " + result.rowsDeleted() + " schedule row(s) across " + result.routesAffected() + " route(s)");
        return result;
    }

    public record UpsertSchedulesRequest(
        @NotNull Long routeId,
        @NotEmpty @Size(max = 62) List<ScheduleService.@Valid ScheduleDayInput> days
    ) {}

    public record BulkUpsertSchedulesRequest(
        List<Long> routeIds,
        @NotEmpty @Size(max = 62) List<ScheduleService.@Valid ScheduleDayInput> days
    ) {}

    public record BulkDeleteSchedulesRequest(
        List<Long> routeIds,
        @NotEmpty @Size(max = 62) List<@NotNull LocalDate> dates
    ) {}

    public record ScheduleResponse(
        Long id,
        Long routeId,
        LocalDate runDate,
        LocalTime morningStart,
        LocalTime morningEnd,
        LocalTime eveningStart,
        LocalTime eveningEnd,
        boolean running,
        String note
    ){
        public static ScheduleResponse from(RunSchedule s){
            return new ScheduleResponse(
                s.getId(),
                s.getRoute().getId(),
                s.getRunDate(),
                s.getMorningStart(),
                s.getMorningEnd(),
                s.getEveningStart(),
                s.getEveningEnd(),
                s.isRunning(),
                s.getNote()
            );
        }
    }
}
