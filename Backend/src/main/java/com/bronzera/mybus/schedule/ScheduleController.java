package com.bronzera.mybus.schedule;

import com.bronzera.mybus.auth.AuthUser;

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
@RequestMapping("/api/v1/schedules")
public class ScheduleController {
    private final ScheduleService scheduleService;

    public ScheduleController(ScheduleService scheduleService){
        this.scheduleService = scheduleService;
    }

    @GetMapping
    public List<ScheduleResponse> listSchedules(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam Long routeId,
        @RequestParam LocalDate start,
        @RequestParam LocalDate end){
            return scheduleService.listSchedules(routeId, start, end, user).stream().map(ScheduleResponse::from).toList();
    }

    @PostMapping
    public List<ScheduleResponse> upsertSchedules(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody UpsertSchedulesRequest request){
            return scheduleService.bulkUpsertSchedules(request.routeId(), request.days(), user).stream().map(ScheduleResponse::from).toList();
    }

    @PostMapping("/bulk")
    public ScheduleService.BulkScheduleResult bulkUpsertAcrossRoutes(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @Valid @RequestBody BulkUpsertSchedulesRequest request
    ) {
        return scheduleService.bulkUpsertAcrossRoutes(request.routeIds(), collegeId, request.days(), user);
    }

    public record UpsertSchedulesRequest(
        @NotNull Long routeId,
        @NotEmpty @Size(max = 62) List<ScheduleService.@Valid ScheduleDayInput> days
    ) {}

    public record BulkUpsertSchedulesRequest(
        List<Long> routeIds,
        @NotEmpty @Size(max = 62) List<ScheduleService.@Valid ScheduleDayInput> days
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
