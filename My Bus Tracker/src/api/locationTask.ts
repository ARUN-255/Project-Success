import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { ApiError, apiRequest, registerStopTracking } from "./client";

export const DRIVER_LOCATION_TASK = "my-bus-tracker-driver-location";
const ACTIVE_TRIP_ID_KEY = "my_bus_tracker_active_trip_id";

type LocationListener = (loc: {
  latitude: number;
  longitude: number;
  ok: boolean;
}) => void;

let activeListener: LocationListener | null = null;

export function setLocationListener(listener: LocationListener | null) {
  activeListener = listener;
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
    distanceInterval: 0,
    foregroundService: {
      notificationTitle,
      notificationBody,
      notificationColor: "#F5B800",
    },
  });
}

export async function stopBackgroundTracking() {
  await AsyncStorage.removeItem(ACTIVE_TRIP_ID_KEY);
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
  if (error || !data) return;

  const { locations } = data as { locations: Location.LocationObject[] };
  const latest = locations?.[locations.length - 1];
  if (!latest) return;

  const rawTripId = await AsyncStorage.getItem(ACTIVE_TRIP_ID_KEY);
  const tripId = rawTripId ? Number(rawTripId) : NaN;
  if (!tripId || Number.isNaN(tripId)) return;

  try {
    await apiRequest<void>("/api/v1/locations/driver-ping", {
      method: "POST",
      auth: true,
      body: {
        tripId,
        latitude: latest.coords.latitude,
        longitude: latest.coords.longitude,
        speedMps: latest.coords.speed ?? 0,
        accuracy: latest.coords.accuracy ?? 0,
        clientTimeMs: Math.round(latest.timestamp),
      },
    });
    activeListener?.({
      latitude: latest.coords.latitude,
      longitude: latest.coords.longitude,
      ok: true,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      await stopBackgroundTracking();
    }
    activeListener?.({
      latitude: latest.coords.latitude,
      longitude: latest.coords.longitude,
      ok: false,
    });
  }
});