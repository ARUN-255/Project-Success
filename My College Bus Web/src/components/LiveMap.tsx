import { Map as MapLibreMap, Marker, NavigationControl, type GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef } from "react";
import type { RouteStop } from "../api/endpoints";
import { MAP_STYLE_URL } from "../config/map";
import {
  computeBounds,
  splitPolylineAtDistance,
  type LatLng,
} from "../utils/polyline";

type LiveMapProps = {
  pathPoints: LatLng[];
  cumDists: number[];
  stops: RouteStop[];
  studentStop: RouteStop | null;
  busPos: LatLng | null;
  busBearingDeg: number;
  busProgressM: number;
  isLive: boolean;
  yourStopLabel: string;
  missingKeyLabel: string;
  followBus: boolean;
  onUserPan: () => void;
};

export function LiveMap({
  pathPoints,
  cumDists,
  stops,
  studentStop,
  busPos,
  busBearingDeg,
  busProgressM,
  isLive,
  yourStopLabel,
  missingKeyLabel,
  followBus,
  onUserPan,
}: LiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const stopMarkersRef = useRef<Marker[]>([]);
  const busMarkerRef = useRef<Marker | null>(null);
  const fittedRef = useRef(false);

  const { travelled, upcoming } = useMemo(() => {
    if (pathPoints.length < 2 || cumDists.length < 2) {
      return {
        travelled: [] as [number, number][],
        upcoming: [] as [number, number][],
      };
    }
    return splitPolylineAtDistance(
      pathPoints,
      cumDists,
      isLive ? busProgressM : 0
    );
  }, [pathPoints, cumDists, isLive, busProgressM]);

  useEffect(() => {
    if (!MAP_STYLE_URL || !containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: MAP_STYLE_URL,
      center: [80.2707, 13.0827],
      zoom: 12,
      attributionControl: false,
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("dragstart", () => onUserPan());
    map.on("load", () => {
      map.addSource("travelled-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "travelled-casing",
        type: "line",
        source: "travelled-source",
        paint: { "line-color": "#FFFFFF", "line-width": 9, "line-opacity": 0.7 },
        layout: { "line-cap": "round", "line-join": "round" },
      });
      map.addLayer({
        id: "travelled-line",
        type: "line",
        source: "travelled-source",
        paint: { "line-color": "#1D4ED8", "line-width": 5.5, "line-opacity": 0.35 },
        layout: { "line-cap": "round", "line-join": "round" },
      });

      map.addSource("upcoming-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "upcoming-casing",
        type: "line",
        source: "upcoming-source",
        paint: { "line-color": "#FFFFFF", "line-width": 9 },
        layout: { "line-cap": "round", "line-join": "round" },
      });
      map.addLayer({
        id: "upcoming-line",
        type: "line",
        source: "upcoming-source",
        paint: { "line-color": "#1E3A8A", "line-width": 5.5 },
        layout: { "line-cap": "round", "line-join": "round" },
      });
    });

    mapRef.current = map;
    return () => {
      stopMarkersRef.current.forEach((m) => m.remove());
      stopMarkersRef.current = [];
      busMarkerRef.current?.remove();
      busMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      fittedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const updateSources = () => {
      const travelledSrc = map.getSource("travelled-source") as GeoJSONSource | undefined;
      const upcomingSrc = map.getSource("upcoming-source") as GeoJSONSource | undefined;
      if (travelledSrc) {
        travelledSrc.setData({
          type: "FeatureCollection",
          features:
            travelled.length >= 2
              ? [
                  {
                    type: "Feature",
                    properties: {},
                    geometry: { type: "LineString", coordinates: travelled },
                  },
                ]
              : [],
        });
      }
      if (upcomingSrc) {
        upcomingSrc.setData({
          type: "FeatureCollection",
          features:
            upcoming.length >= 2
              ? [
                  {
                    type: "Feature",
                    properties: {},
                    geometry: { type: "LineString", coordinates: upcoming },
                  },
                ]
              : [],
        });
      }
    };

    if (map.isStyleLoaded()) {
      updateSources();
    } else {
      map.once("load", updateSources);
    }
  }, [travelled, upcoming]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || fittedRef.current) return;
    const pts =
      pathPoints.length >= 2
        ? pathPoints
        : stops.map((s) => ({ lat: s.latitude, lon: s.longitude }));
    const bounds = computeBounds(pts);
    if (!bounds) return;
    fittedRef.current = true;
    map.fitBounds([bounds.sw, bounds.ne], { padding: 56, duration: 400 });
  }, [pathPoints, stops]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = [];

    for (const s of stops) {
      const isMine = studentStop?.stopId === s.stopId;
      const el = document.createElement("div");
      el.className = "flex items-center gap-1 pointer-events-auto";

      const dot = document.createElement("div");
      dot.className = isMine
        ? "h-4 w-4 rounded-full border-2 border-white bg-deep-orange shadow"
        : "h-3 w-3 rounded-full border-2 border-white bg-deep-navy shadow";

      const label = document.createElement("span");
      label.className = isMine
        ? "rounded-full bg-deep-orange px-2 py-0.5 text-[11px] font-bold text-white shadow whitespace-nowrap"
        : "rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-deep-navy shadow whitespace-nowrap";
      label.textContent = isMine ? `${s.stopName} · ${yourStopLabel}` : s.stopName;

      el.appendChild(dot);
      el.appendChild(label);

      const marker = new Marker({ element: el, anchor: "left" })
        .setLngLat([s.longitude, s.latitude])
        .addTo(map);
      stopMarkersRef.current.push(marker);
    }
  }, [stops, studentStop, yourStopLabel]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!busPos) {
      busMarkerRef.current?.remove();
      busMarkerRef.current = null;
      return;
    }

    if (!busMarkerRef.current) {
      const el = document.createElement("div");
      el.className =
        "flex h-11 w-9 items-center justify-center drop-shadow-[0_4px_8px_rgba(27,20,80,0.35)]";
      el.innerHTML = `<svg width="32" height="44" viewBox="0 0 32 44" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="2" width="26" height="40" rx="8" fill="#FF8A00" stroke="#FFFFFF" stroke-width="2.5"/><rect x="6" y="7" width="20" height="9" rx="3" fill="#1B1450"/><rect x="8" y="20" width="16" height="5" rx="2" fill="#FFF3E8"/><rect x="8" y="28" width="16" height="5" rx="2" fill="#FFF3E8"/><rect x="6" y="37" width="6" height="2.5" rx="1.2" fill="#E5384F"/><rect x="20" y="37" width="6" height="2.5" rx="1.2" fill="#E5384F"/></svg>`;
      busMarkerRef.current = new Marker({ element: el })
        .setLngLat([busPos.lon, busPos.lat])
        .addTo(map);
    } else {
      busMarkerRef.current.setLngLat([busPos.lon, busPos.lat]);
      busMarkerRef.current.setRotation(busBearingDeg * 0);
    }

    if (followBus) {
      map.easeTo({
        center: [busPos.lon, busPos.lat],
        zoom: Math.max(map.getZoom(), 14.5),
        duration: 450,
      });
    }
  }, [busPos, busBearingDeg, followBus]);

  if (!MAP_STYLE_URL) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-card border border-border-light bg-soft-grey p-6 text-center text-sm text-text-secondary">
        {missingKeyLabel}
      </div>
    );
  }

  return <div ref={containerRef} className="h-full min-h-[340px] w-full" />;
}
