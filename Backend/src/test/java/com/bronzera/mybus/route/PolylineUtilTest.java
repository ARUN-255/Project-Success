package com.bronzera.mybus.route;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class PolylineUtilTest {

    @Test
    void encodeDecodeRoundTrip() {
        List<PolylineUtil.LatLng> points = List.of(
            new PolylineUtil.LatLng(13.0694, 80.1948),
            new PolylineUtil.LatLng(13.0850, 80.2101),
            new PolylineUtil.LatLng(13.1143, 80.1548)
        );

        String encoded = PolylineUtil.encode(points);
        assertFalse(encoded.isEmpty());

        List<PolylineUtil.LatLng> decoded = PolylineUtil.decode(encoded);
        assertEquals(points.size(), decoded.size());
        for (int i = 0; i < points.size(); i++) {
            assertEquals(points.get(i).lat(), decoded.get(i).lat(), 1e-4);
            assertEquals(points.get(i).lon(), decoded.get(i).lon(), 1e-4);
        }
    }

    @Test
    void distanceAlongPathIncreasesAlongRoute() {
        List<PolylineUtil.LatLng> path = List.of(
            new PolylineUtil.LatLng(13.0000, 80.0000),
            new PolylineUtil.LatLng(13.0100, 80.0000),
            new PolylineUtil.LatLng(13.0200, 80.0000)
        );

        int d0 = PolylineUtil.distanceAlongPathMeters(path, 13.0000, 80.0000);
        int d1 = PolylineUtil.distanceAlongPathMeters(path, 13.0100, 80.0000);
        int d2 = PolylineUtil.distanceAlongPathMeters(path, 13.0200, 80.0000);

        assertEquals(0, d0);
        assertTrue(d1 > 1000 && d1 < 1200);
        assertTrue(d2 > d1);
    }

    @Test
    void projectStopsMonotonically_outAndBackRoute_choosesSecondPassForLaterStop() {
        PolylineUtil.LatLng a = new PolylineUtil.LatLng(13.0000, 80.0000);
        PolylineUtil.LatLng b = new PolylineUtil.LatLng(13.0100, 80.0000);
        PolylineUtil.LatLng c = new PolylineUtil.LatLng(13.0200, 80.0000);

        // Out-and-back path: A -> B -> C -> B -> A
        List<PolylineUtil.LatLng> path = List.of(a, b, c, b, a);
        List<PolylineUtil.LatLng> stops = List.of(a, b, c, b, a);

        List<Integer> distances = PolylineUtil.projectStopsMonotonically(path, stops);
        assertEquals(5, distances.size());

        for (int i = 1; i < distances.size(); i++) {
            assertTrue(distances.get(i) >= distances.get(i - 1),
                "Expected non-decreasing distances, got: " + distances);
        }

        // First pass of B (~1112m), turnaround C (~2224m), second pass of B (~3336m), return to A (~4448m)
        assertEquals(0, distances.get(0));
        assertTrue(distances.get(1) > 1000 && distances.get(1) < 1250);
        assertTrue(distances.get(2) > 2100 && distances.get(2) < 2350);
        assertTrue(distances.get(3) > distances.get(2) + 900,
            "Second pass of junction B should be > C's distance, got: " + distances);
        assertTrue(distances.get(4) > distances.get(3) + 900);
    }
}