import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { ApiError, apiRequest, registerStopTracking } from "./client";

export const DRIVER_LOCATION_TASK = "my-bus-tracker-driver-location";
const ACTIVE_TRIP_ID_KEY = "my_bus_tracker_active_trip_id";
const ACTIVE_TRIP_META_KEY = "my_bus_tracker_active_trip_meta";
const PENDING_PINGS_KEY = "my_bus_tracker_pending_pings";
const MAX_QUEUED_PINGS = 100;

export type ActiveTripMeta = {
  tripId: number;
  routeId: number;
  name: string;
  busNumber: string;
  tripType: "MORNING" | "EVENING";
  startedAt: string;
};

type QueuedPing = {
  tripId: number;
  latitude: number;
  longitude: number;
  speedMps: number;
  accuracy: number;
  clientTimeMs: number;
};

type LocationListener = (loc: {
  latitude: number;
  longitude: number;
  ok: boolean;
}) => void;

let activeListener: LocationListener | null = null;

export function setLocationListener(listener: LocationListener | null) {
  activeListener = listener;
}

export async function saveActiveTripMeta(meta: ActiveTripMeta) {
  await AsyncStorage.setItem(ACTIVE_TRIP_META_KEY, JSON.stringify(meta));
}

export async function getActiveTripMeta(): Promise<ActiveTripMeta | null> {
  const raw = await AsyncStorage.getItem(ACTIVE_TRIP_META_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ActiveTripMeta;
  } catch {
    return null;
  }
}

export async function clearActiveTripMeta() {
  await AsyncStorage.removeItem(ACTIVE_TRIP_META_KEY);
}

async function enqueuePing(ping: QueuedPing) {
  try {
    const raw = await AsyncStorage.getItem(PENDING_PINGS_KEY);
    const list: QueuedPing[] = raw ? JSON.parse(raw) : [];
    list.push(ping);
    const trimmed = list.slice(-MAX_QUEUED_PINGS);
    await AsyncStorage.setItem(PENDING_PINGS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

async function flushQueuedPings() {
  try {
    const raw = await AsyncStorage.getItem(PENDING_PINGS_KEY);
    if (!raw) return;
    const list: QueuedPing[] = JSON.parse(raw);
    if (list.length === 0) return;

    const remaining: QueuedPing[] = [];
    for (let i = 0; i < list.length; i++) {
      try {
        await apiRequest<void>("/api/v1/locations/driver-ping", {
          method: "POST",
          auth: true,
          body: list[i],
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          await AsyncStorage.removeItem(PENDING_PINGS_KEY);
          throw err;
        }
        // Drop permanent 4xx rejections (e.g. 400 malformed, 403, 404, 409)
        // so one rejected ping cannot block newer pings behind it.
        // Retain transient failures (0 network/timeout, 429 rate limit, 5xx).
        if (
          err instanceof ApiError &&
          err.status >= 400 &&
          err.status < 500 &&
          err.status !== 429
        ) {
          continue;
        }
        remaining.push(...list.slice(i));
        break;
      }
    }
    if (remaining.length === 0) {
      await AsyncStorage.removeItem(PENDING_PINGS_KEY);
    } else {
      await AsyncStorage.setItem(PENDING_PINGS_KEY, JSON.stringify(remaining));
    }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) throw err;
  }
}

export async function startBackgroundTracking(
  tripId: number,
  notificationTitle: string,
  notificationBody: string
) {
  await AsyncStorage.setItem(ACTIVE_TRIP_ID_KEY, String(tripId));
  const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(
    DRIVER_LOCATION_TASK
  );
  if (alreadyRunning) {
    await Location.stopLocationUpdatesAsync(DRIVER_LOCATION_TASK);
  }

  await Location.startLocationUpdatesAsync(DRIVER_LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 3000,
    distanceInterval: 10,
    foregroundService: {
      notificationTitle,
      notificationBody,
      notificationColor: "#F5B800",
    },
  });
}

export async function stopBackgroundTracking() {
  await AsyncStorage.removeItem(ACTIVE_TRIP_ID_KEY);
  await AsyncStorage.removeItem(PENDING_PINGS_KEY);
  await clearActiveTripMeta();
  try {
    const running = await Location.hasStartedLocationUpdatesAsync(
      DRIVER_LOCATION_TASK
    );
    if (running) {
      await Location.stopLocationUpdatesAsync(DRIVER_LOCATION_TASK);
    }
  } catch {
    // ignore if already stopped
  }
}

registerStopTracking(stopBackgroundTracking);

TaskManager.defineTask(DRIVER_LOCATION_TASK, async ({ data, error }) => {
  if (error || !data) {
    if (error) {
      activeListener?.({ latitude: 0, longitude: 0, ok: false });
    }
    return;
  }

  const { locations } = data as { locations: Location.LocationObject[] };
  const latest = locations?.[locations.length - 1];
  if (!latest) return;

  const rawTripId = await AsyncStorage.getItem(ACTIVE_TRIP_ID_KEY);
  const tripId = rawTripId ? Number(rawTripId) : NaN;
  if (!tripId || Number.isNaN(tripId)) return;

  const ping: QueuedPing = {
    tripId,
    latitude: latest.coords.latitude,
    longitude: latest.coords.longitude,
    speedMps: latest.coords.speed ?? 0,
    accuracy: latest.coords.accuracy ?? 0,
    clientTimeMs: Math.round(latest.timestamp),
  };

  try {
    await flushQueuedPings();
    await apiRequest<void>("/api/v1/locations/driver-ping", {
      method: "POST",
      auth: true,
      body: ping,
    });
    activeListener?.({
      latitude: latest.coords.latitude,
      longitude: latest.coords.longitude,
      ok: true,
    });
  } catch (err) {
    if (
      err instanceof ApiError &&
      (err.status === 401 || err.status === 403 || err.status === 409)
    ) {
      await stopBackgroundTracking();
    } else if (err instanceof ApiError && err.status === 0) {
      await enqueuePing(ping);
    }
    activeListener?.({
      latitude: latest.coords.latitude,
      longitude: latest.coords.longitude,
      ok: false,
    });
  }
});