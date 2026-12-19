import AsyncStorage from "@react-native-async-storage/async-storage";

const NOTIF_KEY = "@my_college_bus_notifications";
const SHARE_LOC_KEY = "@my_college_bus_share_location";
const SHARE_EXPLAINER_KEY = "@my_college_bus_share_explainer_seen";
const PUSH_EXPLAINER_KEY = "@my_college_bus_push_explainer_seen";
const LAST_PUSH_TOKEN_KEY = "@my_college_bus_last_push_token";
const LAST_SEEN_ANNOUNCEMENT_KEY = "@my_college_bus_last_seen_announcement_id";

export type NotificationPrefs = {
  busStarted: boolean;
  busNearStop: boolean;
  busNotRunning: boolean;
  announcements: boolean;
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  busStarted: true,
  busNearStop: true,
  busNotRunning: true,
  announcements: true,
};

export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  try {
    const raw = await AsyncStorage.getItem(NOTIF_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      busStarted: parsed.busStarted ?? true,
      busNearStop: parsed.busNearStop ?? true,
      busNotRunning: parsed.busNotRunning ?? true,
      announcements: parsed.announcements ?? true,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export async function saveNotificationPrefs(
  prefs: NotificationPrefs
): Promise<void> {
  await AsyncStorage.setItem(NOTIF_KEY, JSON.stringify(prefs));
}

export async function getShareLocationPref(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(SHARE_LOC_KEY);
    return val === "true";
  } catch {
    return false;
  }
}

export async function setShareLocationPref(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(SHARE_LOC_KEY, enabled ? "true" : "false");
}

export async function hasSeenShareExplainer(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(SHARE_EXPLAINER_KEY);
    return val === "true";
  } catch {
    return false;
  }
}

export async function markShareExplainerSeen(): Promise<void> {
  await AsyncStorage.setItem(SHARE_EXPLAINER_KEY, "true");
}

export async function hasSeenPushExplainer(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(PUSH_EXPLAINER_KEY);
    return val === "true";
  } catch {
    return false;
  }
}

export async function markPushExplainerSeen(): Promise<void> {
  await AsyncStorage.setItem(PUSH_EXPLAINER_KEY, "true");
}

export async function getLastPushToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(LAST_PUSH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveLastPushToken(token: string): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_PUSH_TOKEN_KEY, token);
  } catch {
    // Best effort cache only
  }
}

export async function clearLastPushToken(): Promise<void> {
  try {
    await AsyncStorage.removeItem(LAST_PUSH_TOKEN_KEY);
  } catch {
    // Best effort cleanup only
  }
}

export const ADS_PLACEHOLDER_ENABLED =
  __DEV__ && process.env.EXPO_PUBLIC_ADS_PLACEHOLDER === "true";

export async function getLastSeenAnnouncementId(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(LAST_SEEN_ANNOUNCEMENT_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export async function setLastSeenAnnouncementId(id: number): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_SEEN_ANNOUNCEMENT_KEY, String(id));
  } catch {
    // Best effort cache only
  }
}
