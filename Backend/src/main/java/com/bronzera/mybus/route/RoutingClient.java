package com.bronzera.mybus.route;

import java.util.List;

public interface RoutingClient {

    List<PolylineUtil.LatLng> getDrivingPath(List<PolylineUtil.LatLng> waypoints);

    int maxWaypoints();

    class RoutingException extends RuntimeException {
        public RoutingException(String message) {
            super(message);
        }

        public RoutingException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}