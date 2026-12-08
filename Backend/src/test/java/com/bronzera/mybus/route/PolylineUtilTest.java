package com.bronzera.mybus.route;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class PolylineUtilTest {

    @Test
    void encodeAndDecodeRoundTrip() {
        List<PolylineUtil.LatLng> points = List.of(
            new PolylineUtil.LatLng(13.06940, 80.19480),
            new PolylineUtil.LatLng(13.08500, 80.21010),
            new PolylineUtil.LatLng(13.11430, 80.15480)
        );

        String encoded = PolylineUtil.encode(points);
        assertFalse(encoded.isBlank());

        List<PolylineUtil.LatLng> decoded = PolylineUtil.decode(encoded);
        assertEquals(points.size(), decoded.size());
        for (int i = 0; i < points.size(); i++) {
            assertEquals(points.get(i).lat(), decoded.get(i).lat(), 1e-5);
            assertEquals(points.get(i).lon(), decoded.get(i).lon(), 1e-5);
        }
    }

    @Test
    void distanceAlongPathProjectsNearestPoint() {
        List<PolylineUtil.LatLng> path = List.of(
            new PolylineUtil.LatLng(13.0000, 80.0000),
            new PolylineUtil.LatLng(13.0000, 80.0100),
            new PolylineUtil.LatLng(13.0000, 80.0200)
        );

        int total = PolylineUtil.totalLengthMeters(path);
        assertTrue(total > 2000 && total < 2300);

        assertEquals(0, PolylineUtil.distanceAlongPathMeters(path, 13.0000, 80.0000));
        assertEquals(total, PolylineUtil.distanceAlongPathMeters(path, 13.0000, 80.0200));

        // Slightly off-road near midpoint (13.0005, 80.0100) should project to ~half total length
        int midAlong = PolylineUtil.distanceAlongPathMeters(path, 13.0005, 80.0100);
        assertTrue(Math.abs(midAlong - (total / 2)) <= 5);
    }
}
