package com.bronzera.mybus.route;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class RoutePathServiceTest {

    @Test
    void fetchAndMergeChunksWithOverlapAndNoDuplicates() {
        List<List<PolylineUtil.LatLng>> calls = new ArrayList<>();

        RoutingClient fakeClient = new RoutingClient() {
            @Override
            public List<PolylineUtil.LatLng> getDrivingPath(List<PolylineUtil.LatLng> waypoints) {
                calls.add(List.copyOf(waypoints));
                // Return each waypoint plus a midpoint between consecutive waypoints
                List<PolylineUtil.LatLng> out = new ArrayList<>();
                for (int i = 0; i < waypoints.size(); i++) {
                    out.add(waypoints.get(i));
                    if (i < waypoints.size() - 1) {
                        out.add(new PolylineUtil.LatLng(
                            (waypoints.get(i).lat() + waypoints.get(i + 1).lat()) / 2.0,
                            (waypoints.get(i).lon() + waypoints.get(i + 1).lon()) / 2.0
                        ));
                    }
                }
                return out;
            }

            @Override
            public int maxWaypoints() {
                return 3;
            }
        };

        RoutePathService service = new RoutePathService(
            null, null, fakeClient, null, null, new ObjectMapper(), new TransactionTemplate()
        );

        List<PolylineUtil.LatLng> fiveStops = List.of(
            new PolylineUtil.LatLng(13.00, 80.00),
            new PolylineUtil.LatLng(13.01, 80.01),
            new PolylineUtil.LatLng(13.02, 80.02),
            new PolylineUtil.LatLng(13.03, 80.03),
            new PolylineUtil.LatLng(13.04, 80.04)
        );

        List<PolylineUtil.LatLng> merged = service.fetchAndMerge(fiveStops);

        // Expect 2 calls: [0,1,2] and [2,3,4]
        assertEquals(2, calls.size());
        assertEquals(3, calls.get(0).size());
        assertEquals(3, calls.get(1).size());
        assertEquals(fiveStops.get(2), calls.get(0).get(2));
        assertEquals(fiveStops.get(2), calls.get(1).get(0));

        // 5 points + 4 midpoints = 9 points (boundary point not duplicated)
        assertEquals(9, merged.size());
        assertEquals(fiveStops.get(0), merged.get(0));
        assertEquals(fiveStops.get(4), merged.get(8));
    }
}