package com.bronzera.mybus.route;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
public class OrsRoutingClient implements RoutingClient {

    private static final Logger log = LoggerFactory.getLogger(OrsRoutingClient.class);

    private final String baseUrl;
    private final String apiKey;
    private final int maxWaypoints;
    private final Duration timeout;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final MeterRegistry meterRegistry;

    public OrsRoutingClient(
        @Value("${app.routing.ors-base-url:https://api.openrouteservice.org}") String baseUrl,
        @Value("${app.routing.ors-api-key:}") String apiKey,
        @Value("${app.routing.max-waypoints:50}") int maxWaypoints,
        @Value("${app.routing.timeout-seconds:10}") long timeoutSeconds,
        ObjectMapper objectMapper,
        MeterRegistry meterRegistry
    ) {
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.maxWaypoints = Math.max(2, maxWaypoints);
        this.timeout = Duration.ofSeconds(Math.max(1, timeoutSeconds));
        this.objectMapper = objectMapper;
        this.meterRegistry = meterRegistry;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(this.timeout)
                .build();
    }

    @PostConstruct
    void warnIfMissingKey() {
        if (apiKey.isEmpty()) {
            log.warn("ORS_API_KEY is not configured; route path generation will return an error until configured.");
        }
    }

    @Override
    public int maxWaypoints() {
        return maxWaypoints;
    }

    @Override
    public List<PolylineUtil.LatLng> getDrivingPath(List<PolylineUtil.LatLng> waypoints) {
        if (apiKey.isEmpty()) {
            recordOrs("missing_key", null);
            throw new RoutingException("Routing service is not configured (missing ORS_API_KEY).");
        }
        if (waypoints == null || waypoints.size() < 2) {
            recordOrs("invalid_waypoints", null);
            throw new RoutingException("At least 2 waypoints are required to generate a route path.");
        }

        Timer.Sample sample = Timer.start(meterRegistry);
        String result = "error";
        try {
            List<double[]> coords = new ArrayList<>(waypoints.size());
            for (PolylineUtil.LatLng wp : waypoints) {
                coords.add(new double[]{wp.lon(), wp.lat()});
            }

            String body = objectMapper.writeValueAsString(Map.of(
                "coordinates", coords,
                "geometry", true
            ));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/v2/directions/driving-car"))
                    .timeout(timeout)
                    .header("Authorization", apiKey)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("ORS directions request failed with status {}", response.statusCode());
                result = "http_error";
                throw new RoutingException("Routing provider returned status " + response.statusCode());
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode routes = root.path("routes");
            if (!routes.isArray() || routes.isEmpty()) {
                result = "empty_route";
                throw new RoutingException("Routing provider returned no route geometry.");
            }

            String encodedGeometry = routes.get(0).path("geometry").asText("");
            if (encodedGeometry.isEmpty()) {
                result = "empty_route";
                throw new RoutingException("Routing provider returned empty geometry.");
            }

            List<PolylineUtil.LatLng> decoded = PolylineUtil.decode(encodedGeometry);
            if (decoded.size() < 2) {
                result = "empty_route";
                throw new RoutingException("Routing provider returned too few path points.");
            }
            result = "success";
            return decoded;
        } catch (RoutingException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            result = "interrupted";
            throw new RoutingException("Routing request was interrupted.", e);
        } catch (Exception e) {
            result = "error";
            throw new RoutingException("Failed to fetch driving path from routing provider.", e);
        } finally {
            recordOrs(result, sample);
        }
    }

    private void recordOrs(String result, Timer.Sample sample) {
        meterRegistry.counter("mybus.ors.requests.total", "result", result).increment();
        if (sample != null) {
            sample.stop(Timer.builder("mybus.ors.requests").tag("result", result).register(meterRegistry));
        }
    }
}
