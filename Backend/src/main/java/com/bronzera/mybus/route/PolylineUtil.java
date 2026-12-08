package com.bronzera.mybus.route;

import java.util.ArrayList;
import java.util.List;

public final class PolylineUtil {

    private static final double EARTH_RADIUS_M = 6_371_000.0;
    private static final double PRECISION = 1e5;

    private PolylineUtil() {}

    public record LatLng(double lat, double lon) {}

    public record ProjectionResult(int distanceMeters, int segmentIndex) {}

    public static String encode(List<LatLng> points) {
        if (points == null || points.isEmpty()) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        long prevLat = 0;
        long prevLon = 0;
        for (LatLng p : points) {
            long lat = Math.round(p.lat() * PRECISION);
            long lon = Math.round(p.lon() * PRECISION);
            encodeValue(lat - prevLat, sb);
            encodeValue(lon - prevLon, sb);
            prevLat = lat;
            prevLon = lon;
        }
        return sb.toString();
    }

    public static List<LatLng> decode(String encoded) {
        List<LatLng> path = new ArrayList<>();
        if (encoded == null || encoded.isEmpty()) {
            return path;
        }
        int index = 0;
        int len = encoded.length();
        int lat = 0;
        int lon = 0;

        while (index < len) {
            int[] dLat = decodeValue(encoded, index);
            lat += dLat[0];
            index = dLat[1];

            if (index >= len) {
                break;
            }

            int[] dLon = decodeValue(encoded, index);
            lon += dLon[0];
            index = dLon[1];

            path.add(new LatLng(lat / PRECISION, lon / PRECISION));
        }
        return path;
    }

    public static double haversineMeters(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double rLat1 = Math.toRadians(lat1);
        double rLat2 = Math.toRadians(lat2);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return EARTH_RADIUS_M * 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));
    }

    public static int totalLengthMeters(List<LatLng> path) {
        if (path == null || path.size() < 2) {
            return 0;
        }
        double total = 0.0;
        for (int i = 0; i < path.size() - 1; i++) {
            LatLng a = path.get(i);
            LatLng b = path.get(i + 1);
            total += haversineMeters(a.lat(), a.lon(), b.lat(), b.lon());
        }
        return (int) Math.round(total);
    }

    public static int distanceAlongPathMeters(List<LatLng> path, double targetLat, double targetLon) {
        return projectOntoPathFrom(path, targetLat, targetLon, 0, 0.0).distanceMeters();
    }

    public static ProjectionResult projectOntoPathFrom(
        List<LatLng> path,
        double targetLat,
        double targetLon,
        int minSegmentIndex,
        double minAlongMeters
    ) {
        if (path == null || path.size() < 2) {
            return new ProjectionResult(0, 0);
        }
        int startSeg = Math.max(0, Math.min(minSegmentIndex, path.size() - 2));
        double cumulative = 0.0;
        for (int i = 0; i < startSeg; i++) {
            LatLng a = path.get(i);
            LatLng b = path.get(i + 1);
            cumulative += haversineMeters(a.lat(), a.lon(), b.lat(), b.lon());
        }

        double bestDist = Double.MAX_VALUE;
        double bestAlong = minAlongMeters;
        int bestSeg = startSeg;

        for (int i = startSeg; i < path.size() - 1; i++) {
            LatLng a = path.get(i);
            LatLng b = path.get(i + 1);
            double segLen = haversineMeters(a.lat(), a.lon(), b.lat(), b.lon());

            if (cumulative + segLen >= minAlongMeters - 1e-6) {
                double cosLat = Math.cos(Math.toRadians((a.lat() + b.lat()) / 2.0));
                double dx = (b.lon() - a.lon()) * cosLat;
                double dy = b.lat() - a.lat();
                double px = (targetLon - a.lon()) * cosLat;
                double py = targetLat - a.lat();
                double lenSq = dx * dx + dy * dy;

                double t = (lenSq == 0.0) ? 0.0 : Math.max(0.0, Math.min(1.0, (px * dx + py * dy) / lenSq));
                if (segLen > 0.0 && cumulative + t * segLen < minAlongMeters) {
                    t = Math.min(1.0, Math.max(0.0, (minAlongMeters - cumulative) / segLen));
                }

                double projLat = a.lat() + t * (b.lat() - a.lat());
                double projLon = a.lon() + t * (b.lon() - a.lon());
                double dist = haversineMeters(targetLat, targetLon, projLat, projLon);

                if (dist < bestDist) {
                    bestDist = dist;
                    bestAlong = cumulative + t * segLen;
                    bestSeg = i;
                }
            }
            cumulative += segLen;
        }
        return new ProjectionResult((int) Math.round(Math.max(minAlongMeters, bestAlong)), bestSeg);
    }

    public static List<Integer> projectStopsMonotonically(List<LatLng> path, List<LatLng> orderedStops) {
        List<Integer> distances = new ArrayList<>(orderedStops.size());
        int minSeg = 0;
        double minAlong = 0.0;
        for (LatLng stop : orderedStops) {
            ProjectionResult res = projectOntoPathFrom(path, stop.lat(), stop.lon(), minSeg, minAlong);
            distances.add(res.distanceMeters());
            minSeg = res.segmentIndex();
            minAlong = res.distanceMeters();
        }
        return distances;
    }

    private static void encodeValue(long value, StringBuilder sb) {
        long v = value < 0 ? ~(value << 1) : (value << 1);
        while (v >= 0x20) {
            sb.append((char) ((0x20 | (v & 0x1f)) + 63));
            v >>= 5;
        }
        sb.append((char) (v + 63));
    }

    private static int[] decodeValue(String encoded, int startIndex) {
        int result = 0;
        int shift = 0;
        int index = startIndex;
        int b;
        do {
            b = encoded.charAt(index++) - 63;
            result |= (b & 0x1f) << shift;
            shift += 5;
        } while (b >= 0x20 && index < encoded.length());
        int delta = (result & 1) != 0 ? ~(result >> 1) : (result >> 1);
        return new int[]{delta, index};
    }
}