package com.bronzera.mybus.route;

import com.bronzera.mybus.trip.Trip;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RoutePathServiceTest {

    @Test
    void fetchAndMergeSplitsAtMaxWaypointsWithOverlap() {
        List<List<PolylineUtil.LatLng>> calls = new ArrayList<>();
        RoutingClient fakeClient = new RoutingClient() {
            @Override
            public List<PolylineUtil.LatLng> getDrivingPath(List<PolylineUtil.LatLng> waypoints) {
                calls.add(waypoints);
                List<PolylineUtil.LatLng> out = new ArrayList<>();
                for (int i = 0; i < waypoints.size(); i++) {
                    out.add(waypoints.get(i));
                    if (i < waypoints.size() - 1) {
                        PolylineUtil.LatLng a = waypoints.get(i);
                        PolylineUtil.LatLng b = waypoints.get(i + 1);
                        out.add(new PolylineUtil.LatLng((a.lat() + b.lat()) / 2.0, (a.lon() + b.lon()) / 2.0));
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
            null, null, null, fakeClient, null, null, new ObjectMapper(), null
        );

        List<PolylineUtil.LatLng> waypoints = List.of(
            new PolylineUtil.LatLng(13.00, 80.00),
            new PolylineUtil.LatLng(13.01, 80.00),
            new PolylineUtil.LatLng(13.02, 80.00),
            new PolylineUtil.LatLng(13.03, 80.00),
            new PolylineUtil.LatLng(13.04, 80.00)
        );

        List<PolylineUtil.LatLng> merged = service.fetchAndMerge(waypoints);
        assertEquals(2, calls.size());
        assertEquals(3, calls.get(0).size());
        assertEquals(3, calls.get(1).size());
        assertEquals(waypoints.get(2), calls.get(1).get(0));
        assertEquals(9, merged.size());
    }

    @Test
    @SuppressWarnings("unchecked")
    void generateProducesIndependentMorningAndEveningPaths() {
        RouteRepository routeRepo = mock(RouteRepository.class);
        RoutePathRepository routePathRepo = mock(RoutePathRepository.class);
        RouteService routeService = mock(RouteService.class);
        EntityManager em = mock(EntityManager.class);
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        TransactionTemplate txTemplate = new TransactionTemplate() {
            @Override
            public <T> T execute(TransactionCallback<T> action) {
                return action.doInTransaction(mock(TransactionStatus.class));
            }
        };

        Route route = mock(Route.class);
        when(routeRepo.findById(1L)).thenReturn(Optional.of(route));
        when(routePathRepo.findByRouteIdAndTripType(eq(1L), any())).thenReturn(Optional.empty());
        when(routePathRepo.save(any(RoutePath.class))).thenAnswer(inv -> inv.getArgument(0));

        Stop s1 = new Stop(); s1.setId(10L); s1.setLatitude(13.00); s1.setLongitude(80.00);
        Stop s2 = new Stop(); s2.setId(11L); s2.setLatitude(13.01); s2.setLongitude(80.00);
        Stop s3 = new Stop(); s3.setId(12L); s3.setLatitude(13.02); s3.setLongitude(80.01);

        RouteStop m1 = new RouteStop(); m1.setStop(s1); m1.setTripType(Trip.TripType.MORNING); m1.setSequenceOrder(1);
        RouteStop m2 = new RouteStop(); m2.setStop(s2); m2.setTripType(Trip.TripType.MORNING); m2.setSequenceOrder(2);

        RouteStop e1 = new RouteStop(); e1.setStop(s3); e1.setTripType(Trip.TripType.EVENING); e1.setSequenceOrder(1);
        RouteStop e2 = new RouteStop(); e2.setStop(s1); e2.setTripType(Trip.TripType.EVENING); e2.setSequenceOrder(2);

        TypedQuery<RouteStop> morningQuery = mock(TypedQuery.class);
        when(morningQuery.setParameter(anyString(), any())).thenReturn(morningQuery);
        when(morningQuery.getResultList()).thenReturn(List.of(m1, m2));

        TypedQuery<RouteStop> eveningQuery = mock(TypedQuery.class);
        when(eveningQuery.setParameter(anyString(), any())).thenReturn(eveningQuery);
        when(eveningQuery.getResultList()).thenReturn(List.of(e1, e2));

        when(em.createQuery(anyString(), eq(RouteStop.class))).thenAnswer(inv -> {
            // Return morningQuery when MORNING is set, eveningQuery when EVENING is set
            TypedQuery<RouteStop> q = mock(TypedQuery.class);
            final Trip.TripType[] captured = new Trip.TripType[1];
            when(q.setParameter(anyString(), any())).thenAnswer(p -> {
                if ("tripType".equals(p.getArgument(0))) {
                    captured[0] = p.getArgument(1);
                }
                return q;
            });
            when(q.getResultList()).thenAnswer(r ->
                captured[0] == Trip.TripType.EVENING ? List.of(e1, e2) : List.of(m1, m2)
            );
            return q;
        });

        RoutingClient client = new RoutingClient() {
            @Override
            public List<PolylineUtil.LatLng> getDrivingPath(List<PolylineUtil.LatLng> waypoints) {
                return waypoints;
            }
            @Override
            public int maxWaypoints() {
                return 50;
            }
        };

        RoutePathService service = new RoutePathService(
            routeRepo, routePathRepo, routeService, client, em, redis, new ObjectMapper(), txTemplate
        );

        RoutePathService.RoutePathResponse morningRes = service.generate(1L, Trip.TripType.MORNING);
        RoutePathService.RoutePathResponse eveningRes = service.generate(1L, Trip.TripType.EVENING);

        assertEquals(Trip.TripType.MORNING, morningRes.tripType());
        assertEquals(Trip.TripType.EVENING, eveningRes.tripType());
        assertNotEquals(morningRes.polyline(), eveningRes.polyline());
        assertTrue(eveningRes.lengthM() > morningRes.lengthM());
        assertEquals(0, morningRes.stops().get(0).distanceAlongM());
        assertTrue(morningRes.stops().get(1).distanceAlongM() > 0);
        assertEquals(0, eveningRes.stops().get(0).distanceAlongM());
        assertTrue(eveningRes.stops().get(1).distanceAlongM() > 0);
    }

    @Test
    void v7MigrationBackfillsEveningStopsAndRoutePathTable() throws Exception {
        Path v7 = Path.of("src/main/resources/db/migration/V7__route_stop_trip_type.sql");
        assertTrue(Files.exists(v7), "V7 migration file must exist");
        String sql = Files.readString(v7);
        assertTrue(sql.contains("ADD COLUMN trip_type"));
        assertTrue(sql.contains("'EVENING'"));
        assertTrue(sql.contains("ROW_NUMBER()"));
        assertTrue(sql.contains("CREATE TABLE route_path"));
        assertTrue(sql.contains("INSERT INTO route_path"));
    }

    @Test
    void parseStartTimeSupportsNowPlusMinutesAndAbsoluteTime() {
        LocalTime base = LocalTime.of(11, 50, 15);
        assertEquals(LocalTime.of(11, 52), RouteSeedRunner.parseStartTime("now+2m", base));
        assertEquals(LocalTime.of(14, 30), RouteSeedRunner.parseStartTime("14:30", base));
    }

    @Test
    void computeRetimedStopsUses25KmhAnd30sPause() {
        LocalTime start = LocalTime.of(12, 0);
        // 0m, 2500m (360s + 30s = 390s = 6m30s), 5000m (another 390s = 13m00s)
        LocalTime[] times = RouteSeedRunner.computeRetimedStops(start, List.of(0, 2500, 5000));
        assertEquals(LocalTime.of(12, 0, 0), times[0]);
        assertEquals(LocalTime.of(12, 6, 30), times[1]);
        assertEquals(LocalTime.of(12, 13, 0), times[2]);
    }
}