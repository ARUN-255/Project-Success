package com.bronzera.mybus.dashboard;

import com.bronzera.mybus.auth.AuthUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardController {

    private final DashboardService dashboardService;

    public DashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping("/live")
    public DashboardService.LiveDashboardResponse getLive(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) Long collegeId
    ) {
        if (collegeId != null) {
            user.assertCollegeAccess(collegeId);
        }
        Long resolvedCollegeId = user.resolveCollege(collegeId);
        return dashboardService.getLiveOverview(resolvedCollegeId);
    }
}
