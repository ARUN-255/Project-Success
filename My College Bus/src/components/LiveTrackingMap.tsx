import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map as MapLibreMap,
  Marker,
  type ViewStateChangeEvent,
} from "@maplibre/maplibre-react-native";
import { useEffect, useMemo, useRef } from "react";
import { Animated, type NativeSyntheticEvent, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { LiveLocationResponse } from "@/api/location";
import type { RouteStop } from "@/api/routes";
import { MAP_STYLE_URL } from "@/config/map";
import { colors, radii } from "@/theme";
import { computeBounds, splitPolylineAtDistance, type LatLng } from "@/utils/polyline";

type MapRegionEvent = ViewStateChangeEvent & {
  userInteraction?: boolean;
};

type Props = {
  pathPoints: LatLng[];
  cumDists: number[];
  stops: RouteStop[];
  studentStop: RouteStop | null;
  live: LiveLocationResponse | null;
  tripEnded: boolean;
  busProgressM: number;
  renderedBusPos: LatLng | null;
  followBus: boolean;
  onUserPan: () => void;
  yourStopLabel: string;
  bodyFont: string;
  cameraRef: React.RefObject<CameraRef | null>;
};

export function LiveTrackingMap({
  pathPoints,
  cumDists,
  stops,
  studentStop,
  live,
  tripEnded,
  busProgressM,
  renderedBusPos,
  followBus,
  onUserPan,
  yourStopLabel,
  bodyFont,
  cameraRef,
}: Props) {
  const initialFittedRef = useRef(false);
  const pulseScale = useRef(new Animated.Value(0.95)).current;
  const pulseOpacity = useRef(new Animated.Value(0.75)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.parallel([
        Animated.timing(pulseScale, {
          toValue: 1.5,
          duration: 1600,
          useNativeDriver: true,
        }),
        Animated.timing(pulseOpacity, {
          toValue: 0,
          duration: 1600,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseScale, pulseOpacity]);

  useEffect(() => {
    if (initialFittedRef.current || pathPoints.length < 2) return;
    const bounds = computeBounds(pathPoints);
    if (!bounds) return;
    initialFittedRef.current = true;
    setTimeout(() => {
      cameraRef.current?.fitBounds(
        [bounds.sw[0], bounds.sw[1], bounds.ne[0], bounds.ne[1]],
        { padding: { top: 110, right: 44, bottom: 50, left: 44 }, duration: 500 }
      );
    }, 250);
  }, [pathPoints, cameraRef]);

  useEffect(() => {
    if (!followBus || !renderedBusPos) return;
    cameraRef.current?.easeTo({
      center: [renderedBusPos.lon, renderedBusPos.lat],
      zoom: 14.5,
      duration: 550,
    });
  }, [followBus, renderedBusPos, cameraRef]);

  const { travelled, upcoming } = useMemo(() => {
    if (pathPoints.length < 2 || cumDists.length < 2) {
      return { travelled: [] as [number, number][], upcoming: [] as [number, number][] };
    }
    return splitPolylineAtDistance(pathPoints, cumDists, live ? busProgressM : 0);
  }, [pathPoints, cumDists, live, busProgressM]);

  const travelledGeoJson = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features:
        travelled.length >= 2
          ? [
              {
                type: "Feature" as const,
                properties: {},
                geometry: { type: "LineString" as const, coordinates: travelled },
              },
            ]
          : [],
    }),
    [travelled]
  );

  const upcomingGeoJson = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features:
        upcoming.length >= 2
          ? [
              {
                type: "Feature" as const,
                properties: {},
                geometry: { type: "LineString" as const, coordinates: upcoming },
              },
            ]
          : [],
    }),
    [upcoming]
  );

  const stopsGeoJson = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: stops.map((s) => ({
        type: "Feature" as const,
        properties: { id: s.stopId, name: s.stopName },
        geometry: {
          type: "Point" as const,
          coordinates: [s.longitude, s.latitude],
        },
      })),
    }),
    [stops]
  );

  const handleRegionWillChange = (e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    const evt = e.nativeEvent as MapRegionEvent;
    if (evt?.userInteraction) {
      onUserPan();
    }
  };

  return (
    <MapLibreMap style={styles.map} mapStyle={MAP_STYLE_URL} onRegionWillChange={handleRegionWillChange}>
      <Camera ref={cameraRef} />

      <GeoJSONSource id="travelled-source" data={travelledGeoJson}>
        <Layer
          type="line"
          id="travelled-casing"
          paint={{ "line-color": "#FFFFFF", "line-width": 9, "line-opacity": 0.7 }}
          layout={{ "line-cap": "round", "line-join": "round" }}
        />
        <Layer
          type="line"
          id="travelled-line"
          paint={{ "line-color": "#1D4ED8", "line-width": 5.5, "line-opacity": 0.35 }}
          layout={{ "line-cap": "round", "line-join": "round" }}
        />
      </GeoJSONSource>

      <GeoJSONSource id="upcoming-source" data={upcomingGeoJson}>
        <Layer
          type="line"
          id="upcoming-casing"
          paint={{ "line-color": "#FFFFFF", "line-width": 9 }}
          layout={{ "line-cap": "round", "line-join": "round" }}
        />
        <Layer
          type="line"
          id="upcoming-line"
          paint={{ "line-color": "#1E3A8A", "line-width": 5.5 }}
          layout={{ "line-cap": "round", "line-join": "round" }}
        />
      </GeoJSONSource>

      <GeoJSONSource id="stops-source" data={stopsGeoJson}>
        <Layer
          type="circle"
          id="stops-dots"
          paint={{
            "circle-radius": 6.5,
            "circle-color": "#FFFFFF",
            "circle-stroke-color": "#1B1450",
            "circle-stroke-width": 2.5,
          }}
        />
        <Layer
          type="symbol"
          id="stops-labels"
          layout={{
            "text-field": ["get", "name"],
            "text-size": 13,
            "text-offset": [0, 1.3],
            "text-allow-overlap": false,
            "text-ignore-placement": false,
          }}
          paint={{
            "text-color": "#1B1450",
            "text-halo-color": "#FFFFFF",
            "text-halo-width": 1.5,
          }}
        />
      </GeoJSONSource>

      {studentStop ? (
        <Marker
          id="student-stop-marker"
          lngLat={[studentStop.longitude, studentStop.latitude]}
          anchor="bottom"
        >
          <View style={styles.yourStopPinWrap}>
            <View style={styles.yourStopBadge}>
              <Text style={[styles.yourStopBadgeText, { fontFamily: bodyFont }]}>
                {yourStopLabel}
              </Text>
            </View>
            <Svg width={24} height={28} viewBox="0 0 24 28" fill="none">
              <Path
                d="M12 1C6.477 1 2 5.477 2 11C2 18.2 12 27 12 27C12 27 22 18.2 22 11C22 5.477 17.523 1 12 1Z"
                fill={colors.deepOrange}
                stroke={colors.white}
                strokeWidth={2}
              />
              <Circle cx={12} cy={11} r={3.5} fill={colors.white} />
            </Svg>
          </View>
        </Marker>
      ) : null}

      {live && !tripEnded && renderedBusPos ? (
        <Marker
          id="live-bus-marker"
          lngLat={[renderedBusPos.lon, renderedBusPos.lat]}
          anchor="center"
        >
          <View style={styles.busMarkerWrap}>
            {!live.stale ? (
              <Animated.View
                style={[
                  styles.busPulseRing,
                  { transform: [{ scale: pulseScale }], opacity: pulseOpacity },
                ]}
              />
            ) : null}
            <View style={[styles.busCircle, live.stale && styles.busCircleStale]}>
              <Svg width={22} height={22} viewBox="0 0 20 20" fill="none">
                <Rect x={4} y={3.5} width={12} height={11} rx={3} fill={colors.white} />
                <Rect
                  x={5.75}
                  y={5.5}
                  width={8.5}
                  height={4.2}
                  rx={1.2}
                  fill={live.stale ? colors.textSecondary : colors.electricBlue}
                />
                <Circle
                  cx={6.75}
                  cy={12}
                  r={1.1}
                  fill={live.stale ? colors.textSecondary : colors.electricBlue}
                />
                <Circle
                  cx={13.25}
                  cy={12}
                  r={1.1}
                  fill={live.stale ? colors.textSecondary : colors.electricBlue}
                />
                <Path
                  d="M6.25 14.5V16.25M13.75 14.5V16.25"
                  stroke={colors.white}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          </View>
        </Marker>
      ) : null}
    </MapLibreMap>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  yourStopPinWrap: { alignItems: "center" },
  yourStopBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.deepOrange,
    marginBottom: 2,
  },
  yourStopBadgeText: { fontSize: 13, fontWeight: "700", color: colors.white },
  busMarkerWrap: { width: 64, height: 64, alignItems: "center", justifyContent: "center" },
  busPulseRing: {
    position: "absolute",
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(43, 47, 208, 0.3)",
  },
  busCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.electricBlue,
    borderWidth: 2.5,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  busCircleStale: { backgroundColor: colors.textSecondary },
});
