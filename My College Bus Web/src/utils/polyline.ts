export type LatLng = {
  lat: number;
  lon: number;
};

export type SnapResult = {
  snapped: LatLng;
  progressM: number;
  distanceToPathM: number;
  offRoute: boolean;
};

export type EtaStatusKind = "early" | "ontime" | "late_amber" | "late_red";

export type EtaDetails = {
  minutes: number;
  arrivalTimeLabel: string;
  statusKind: EtaStatusKind;
  lateMinutes: number;
};

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatTime12h(timeStr: string | null | undefined): string {
  if (!timeStr) return "";
  const parts = timeStr.split(":");
  if (parts.length < 2) return timeStr;
  const hour24 = Number(parts[0]);
  const minute = parts[1];
  if (Number.isNaN(hour24)) return timeStr;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${suffix}`;
}

export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  if (!encoded) return points;

  let index = 0;
  let lat = 0;
  let lon = 0;
  const len = encoded.length;

  while (index < len) {
    for (const isLon of [false, true]) {
      let shift = 0;
      let result = 0;
      while (index < len) {
        const b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
        if (b < 0x20) break;
      }
      const delta = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      if (isLon) {
        lon += delta;
      } else {
        lat += delta;
      }
    }
    points.push({ lat: lat / 1e5, lon: lon / 1e5 });
  }
  return points;
}

export function cumulativeDistancesMeters(points: LatLng[]): number[] {
  if (points.length === 0) return [];
  const cum: number[] = [0];
  for (let i = 0; i < points.length - 1; i++) {
    const d = haversineDistanceMeters(
      points[i].lat,
      points[i].lon,
      points[i + 1].lat,
      points[i + 1].lon
    );
    cum.push(cum[i] + d);
  }
  return cum;
}

export function interpolateAtDistance(
  points: LatLng[],
  cumDists: number[],
  distanceM: number
): LatLng {
  if (points.length === 0) return { lat: 0, lon: 0 };
  if (distanceM <= 0 || points.length === 1) return points[0];
  const total = cumDists[cumDists.length - 1];
  if (distanceM >= total) return points[points.length - 1];

  for (let i = 0; i < cumDists.length - 1; i++) {
    if (cumDists[i] <= distanceM && distanceM <= cumDists[i + 1]) {
      const seg = cumDists[i + 1] - cumDists[i];
      const t = seg > 0 ? (distanceM - cumDists[i]) / seg : 0;
      return {
        lat: points[i].lat + t * (points[i + 1].lat - points[i].lat),
        lon: points[i].lon + t * (points[i + 1].lon - points[i].lon),
      };
    }
  }
  return points[points.length - 1];
}

export function splitPolylineAtDistance(
  points: LatLng[],
  cumDists: number[],
  distanceM: number
): { travelled: [number, number][]; upcoming: [number, number][] } {
  if (points.length < 2) {
    const coords = points.map((p) => [p.lon, p.lat] as [number, number]);
    return { travelled: [], upcoming: coords };
  }
  const total = cumDists[cumDists.length - 1];
  const clamped = Math.max(0, Math.min(total, distanceM));
  const splitPt = interpolateAtDistance(points, cumDists, clamped);

  const travelled: [number, number][] = [];
  const upcoming: [number, number][] = [];

  for (let i = 0; i < points.length; i++) {
    if (cumDists[i] <= clamped) {
      travelled.push([points[i].lon, points[i].lat]);
    } else {
      if (upcoming.length === 0) {
        const splitCoord: [number, number] = [splitPt.lon, splitPt.lat];
        if (travelled.length > 0) {
          const last = travelled[travelled.length - 1];
          if (last[0] !== splitCoord[0] || last[1] !== splitCoord[1]) {
            travelled.push(splitCoord);
          }
        }
        upcoming.push(splitCoord);
      }
      upcoming.push([points[i].lon, points[i].lat]);
    }
  }

  if (upcoming.length === 0) {
    upcoming.push([splitPt.lon, splitPt.lat]);
  }

  return { travelled, upcoming };
}

export function computeMaxAdvanceMeters(
  speedKmh: number,
  elapsedSeconds: number
): number {
  const safeSpeed = Math.max(0, speedKmh);
  const safeElapsed = Math.max(0, elapsedSeconds);
  return Math.max(400, ((safeSpeed * safeElapsed) / 3.6) * 3);
}

export function snapToPath(
  points: LatLng[],
  cumDists: number[],
  targetLat: number,
  targetLon: number,
  lastProgressM: number | null,
  maxBackwardsM = 50,
  maxOffRouteM = 80,
  maxAdvanceM?: number
): SnapResult {
  const fallbackProgress = lastProgressM ?? 0;
  if (points.length < 2) {
    return {
      snapped: { lat: targetLat, lon: targetLon },
      progressM: fallbackProgress,
      distanceToPathM: 0,
      offRoute: false,
    };
  }

  const total = cumDists[cumDists.length - 1] ?? 0;
  const minAlong =
    lastProgressM === null ? 0 : Math.max(0, lastProgressM - maxBackwardsM);
  const maxAlong =
    lastProgressM === null || maxAdvanceM == null
      ? total
      : Math.min(total, lastProgressM + Math.max(0, maxAdvanceM));

  let startSeg = 0;
  for (let i = 0; i < cumDists.length - 1; i++) {
    if (cumDists[i + 1] >= minAlong) {
      startSeg = i;
      break;
    }
  }

  let bestDist = Number.MAX_VALUE;
  let bestAlong = minAlong;
  let bestPoint: LatLng = { lat: targetLat, lon: targetLon };

  for (let i = startSeg; i < points.length - 1; i++) {
    if (cumDists[i] > maxAlong) {
      break;
    }

    const a = points[i];
    const b = points[i + 1];
    const segLen = cumDists[i + 1] - cumDists[i];

    const cosLat = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
    const dx = (b.lon - a.lon) * cosLat;
    const dy = b.lat - a.lat;
    const px = (targetLon - a.lon) * cosLat;
    const py = targetLat - a.lat;
    const lenSq = dx * dx + dy * dy;

    let t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
    if (segLen > 0) {
      const along = cumDists[i] + t * segLen;
      if (along < minAlong) {
        t = Math.min(1, Math.max(0, (minAlong - cumDists[i]) / segLen));
      } else if (along > maxAlong) {
        t = Math.min(1, Math.max(0, (maxAlong - cumDists[i]) / segLen));
      }
    }

    const projLat = a.lat + t * (b.lat - a.lat);
    const projLon = a.lon + t * (b.lon - a.lon);
    const dist = haversineDistanceMeters(targetLat, targetLon, projLat, projLon);

    if (dist < bestDist) {
      bestDist = dist;
      bestAlong = cumDists[i] + t * segLen;
      bestPoint = { lat: projLat, lon: projLon };
    }
  }

  if (bestDist > maxOffRouteM) {
    return {
      snapped: { lat: targetLat, lon: targetLon },
      progressM: fallbackProgress,
      distanceToPathM: bestDist,
      offRoute: true,
    };
  }

  return {
    snapped: bestPoint,
    progressM: bestAlong,
    distanceToPathM: bestDist,
    offRoute: false,
  };
}

export function computeMedianSpeedKmh(recentSpeeds: number[]): number {
  if (recentSpeeds.length === 0) return 10;
  const sorted = [...recentSpeeds].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.max(10, median);
}

export function computeEtaDetails(
  remainingMeters: number,
  speedKmh: number,
  scheduledTimeStr: string | null | undefined,
  now = new Date()
): EtaDetails {
  const safeSpeed = Math.max(10, speedKmh);
  const safeMeters = Math.max(0, remainingMeters);
  const minutes = Math.max(0, Math.round((safeMeters / 1000 / safeSpeed) * 60));

  const arrival = new Date(now.getTime() + minutes * 60_000);
  const hour24 = arrival.getHours();
  const minStr = String(arrival.getMinutes()).padStart(2, "0");
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const arrivalTimeLabel = `${hour12}:${minStr} ${suffix}`;

  let statusKind: EtaStatusKind = "ontime";
  let lateMinutes = 0;

  if (scheduledTimeStr) {
    const parts = scheduledTimeStr.split(":");
    if (parts.length >= 2) {
      const schedH = Number(parts[0]);
      const schedM = Number(parts[1]);
      if (!Number.isNaN(schedH) && !Number.isNaN(schedM)) {
        const sched = new Date(now);
        sched.setHours(schedH, schedM, 0, 0);
        const diffMin = Math.round((arrival.getTime() - sched.getTime()) / 60_000);
        if (diffMin <= -2) {
          statusKind = "early";
        } else if (diffMin <= 1) {
          statusKind = "ontime";
        } else if (diffMin <= 5) {
          statusKind = "late_amber";
          lateMinutes = diffMin;
        } else {
          statusKind = "late_red";
          lateMinutes = diffMin;
        }
      }
    }
  }

  return { minutes, arrivalTimeLabel, statusKind, lateMinutes };
}

export function computeBounds(points: LatLng[]): {
  ne: [number, number];
  sw: [number, number];
} | null {
  if (points.length === 0) return null;
  let minLat = points[0].lat;
  let maxLat = points[0].lat;
  let minLon = points[0].lon;
  let maxLon = points[0].lon;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }
  return {
    ne: [maxLon, maxLat],
    sw: [minLon, minLat],
  };
}

export function computeBearingDeg(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLon = toRad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function interpolateWithBearing(
  points: LatLng[],
  cumDists: number[],
  distanceM: number
): { point: LatLng; bearingDeg: number } {
  if (points.length === 0) return { point: { lat: 0, lon: 0 }, bearingDeg: 0 };
  if (points.length === 1) return { point: points[0], bearingDeg: 0 };

  const total = cumDists[cumDists.length - 1];
  const clamped = Math.max(0, Math.min(total, distanceM));

  for (let i = 0; i < cumDists.length - 1; i++) {
    if (cumDists[i] <= clamped && clamped <= cumDists[i + 1]) {
      const seg = cumDists[i + 1] - cumDists[i];
      const t = seg > 0 ? (clamped - cumDists[i]) / seg : 0;
      return {
        point: {
          lat: points[i].lat + t * (points[i + 1].lat - points[i].lat),
          lon: points[i].lon + t * (points[i + 1].lon - points[i].lon),
        },
        bearingDeg: computeBearingDeg(points[i], points[i + 1]),
      };
    }
  }

  return {
    point: points[points.length - 1],
    bearingDeg: computeBearingDeg(
      points[points.length - 2],
      points[points.length - 1]
    ),
  };
}
