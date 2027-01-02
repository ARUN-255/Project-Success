import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map as MapLibreMap,
  Marker,
  type ViewStateChangeEvent,
} from "@maplibre/maplibre-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { type NativeSyntheticEvent, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { LiveLocationResponse } from "@/api/location";
import type { RouteStop } from "@/api/routes";
import { MAP_STYLE_URL } from "@/config/map";
import { colors, radii, shadows } from "@/theme";
import { computeBounds, splitPolylineAtDistance, type LatLng } from "@/utils/polyline";

type MapRegionEvent = ViewStateChangeEvent & {
  userInteraction?: boolean;
  bearing?: number;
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
  busBearingDeg: number;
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
  busBearingDeg,
  followBus,
  onUserPan,
  yourStopLabel,
  bodyFont,
  cameraRef,
}: Props) {
  const initialFittedRef = useRef(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapBearing, setMapBearing] = useState(0);
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!MAP_STYLE_URL || !mapReady || initialFittedRef.current || pathPoints.length < 2) return;
    const bounds = computeBounds(pathPoints);
    if (!bounds) return;
    initialFittedRef.current = true;
    setTimeout(() => {
      try {
        cameraRef.current?.fitBounds(
          [bounds.sw[0], bounds.sw[1], bounds.ne[0], bounds.ne[1]],
          { padding: { top: 110, right: 44, bottom: 260, left: 44 }, duration: 500 }
        );
      } catch {}
    }, 250);
  }, [mapReady, pathPoints, cameraRef]);

  useEffect(() => {
    if (!MAP_STYLE_URL || !mapReady || !followBus || !renderedBusPos) return;
    try {
      cameraRef.current?.easeTo({
        center: [renderedBusPos.lon, renderedBusPos.lat],
        zoom: 16.8,
        bearing: busBearingDeg,
        pitch: 45,
        padding: { top: 80, right: 0, bottom: 320, left: 0 },
        duration: 550,
      });
    } catch {}
  }, [mapReady, followBus, renderedBusPos, busBearingDeg, cameraRef]);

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

  const otherStops = useMemo(
    () => stops.filter((s) => s.stopId !== studentStop?.stopId),
    [stops, studentStop]
  );

  const handleRegionWillChange = (e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    const evt = e.nativeEvent as MapRegionEvent;
    if (typeof evt?.bearing === "number") {
      setMapBearing(evt.bearing);
    }
    if (evt?.userInteraction) {
      onUserPan();
    }
  };

  const handleRegionChange = (e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    const evt = e.nativeEvent as MapRegionEvent;
    if (typeof evt?.bearing === "number") {
      setMapBearing(evt.bearing);
    }
  };

  if (!MAP_STYLE_URL) {
    return (
      <View style={styles.missingKeyWrap}>
        {__DEV__ ? (
          <View style={styles.missingKeyCard}>
            <Text style={[styles.missingKeyText, { fontFamily: bodyFont }]}>
              Map key missing, see .env
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  const relativeBusDeg = ((busBearingDeg - mapBearing) % 360 + 360) % 360;

  return (
    <MapLibreMap
      style={styles.map}
      mapStyle={MAP_STYLE_URL}
      compass={false}
      logoPosition={{
        bottom:
          Math.max(190, Math.min(255, Math.round(winH * 0.34))) +
          68 +
          Math.max(10, insets.bottom),
        right: 48,
      }}
      attributionPosition={{
        bottom:
          Math.max(190, Math.min(255, Math.round(winH * 0.34))) +
          68 +
          Math.max(10, insets.bottom),
        right: 18,
      }}
      onRegionWillChange={handleRegionWillChange}
      onRegionIsChanging={handleRegionChange}
      onRegionDidChange={handleRegionChange}
      onDidFinishLoadingStyle={() => setMapReady(true)}
    >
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

      {otherStops.map((s) => (
        <Marker
          key={`stop-${s.stopId}`}
          id={`stop-marker-${s.stopId}`}
          lngLat={[s.longitude, s.latitude]}
          anchor="bottom"
        >
          <View style={styles.stopMarkerRow}>
            <Svg width={20} height={24} viewBox="0 0 24 28" fill="none">
              <Path
                d="M12 1C6.477 1 2 5.477 2 11C2 18.2 12 27 12 27C12 27 22 18.2 22 11C22 5.477 17.523 1 12 1Z"
                fill="#1B1450"
                stroke="#FFFFFF"
                strokeWidth={2}
              />
              <Circle cx={12} cy={11} r={3.5} fill="#FFFFFF" />
            </Svg>
            <View style={styles.stopLabelPill}>
              <Text numberOfLines={1} style={[styles.stopLabelText, { fontFamily: bodyFont }]}>
                {s.stopName}
              </Text>
            </View>
          </View>
        </Marker>
      ))}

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
            <Svg width={26} height={30} viewBox="0 0 24 28" fill="none">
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
          <View
            style={[
              styles.busToyWrap,
              { transform: [{ rotate: `${relativeBusDeg}deg` }] },
            ]}
          >
            <Svg width={36} height={54} viewBox="0 0 36 54" fill="none">
              <Rect x={5} y={4} width={26} height={46} rx={7} fill="rgba(27,20,80,0.22)" />
              <Rect
                x={4}
                y={2}
                width={28}
                height={46}
                rx={7}
                fill={live.stale ? "#8E8AA8" : "#FF9F1C"}
                stroke="#FFFFFF"
                strokeWidth={2}
              />
              <Rect x={7} y={6} width={22} height={9} rx={3} fill="#1B1450" />
              <Rect
                x={8}
                y={18}
                width={20}
                height={18}
                rx={3}
                fill={live.stale ? "#B4B1C9" : "#FFC21A"}
              />
              <Rect x={11} y={21} width={14} height={5} rx={1.5} fill="#FFFFFF" opacity={0.75} />
              <Rect x={11} y={29} width={14} height={5} rx={1.5} fill="#FFFFFF" opacity={0.75} />
              <Rect x={7} y={39} width={22} height={4} rx={1.5} fill="#1B1450" opacity={0.7} />
              <Circle cx={9} cy={4} r={1.8} fill="#FFF7AE" />
              <Circle cx={27} cy={4} r={1.8} fill="#FFF7AE" />
              <Rect x={7} y={45} width={5} height={2} rx={1} fill="#E5384F" />
              <Rect x={24} y={45} width={5} height={2} rx={1} fill="#E5384F" />
            </Svg>
          </View>
        </Marker>
      ) : null}
    </MapLibreMap>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  missingKeyWrap: {
    flex: 1,
    backgroundColor: "#EFEFF7",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  missingKeyCard: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radii.card,
    backgroundColor: "#FFF1F2",
    borderWidth: 1.5,
    borderColor: "#FECDD3",
  },
  missingKeyText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.error,
    textAlign: "center",
  },
  stopMarkerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  stopLabelPill: {
    maxWidth: 150,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderWidth: 1,
    borderColor: "rgba(27, 20, 80, 0.14)",
    ...shadows.soft,
  },
  stopLabelText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1B1450",
  },
  yourStopPinWrap: { alignItems: "center" },
  yourStopBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.deepOrange,
    marginBottom: 2,
    ...shadows.soft,
  },
  yourStopBadgeText: { fontSize: 13, fontWeight: "700", color: colors.white },
  busToyWrap: { width: 44, height: 60, alignItems: "center", justifyContent: "center" },
});
