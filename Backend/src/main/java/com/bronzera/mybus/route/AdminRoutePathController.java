package com.bronzera.mybus.route;

import com.bronzera.mybus.auth.AuthUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/routes")
public class AdminRoutePathController {

    private final RoutePathService routePathService;

    public AdminRoutePathController(RoutePathService routePathService) {
        this.routePathService = routePathService;
    }

    @PostMapping("/{routeId}/path/generate")
    public RoutePathService.RoutePathResponse generatePath(
        @PathVariable Long routeId,
        @AuthenticationPrincipal AuthUser user
    ) {
        return routePathService.generateForAdmin(routeId, user);
    }
}