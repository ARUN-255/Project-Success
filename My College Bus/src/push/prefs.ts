import type { NotificationPrefsResponse } from "@/api/me";
import type { NotificationPrefs } from "@/utils/settings";

export function prefsFromApi(dto: NotificationPrefsResponse): NotificationPrefs {
  return {
    busStarted: Boolean(dto.notifyStarted),
    busNearStop: Boolean(dto.notifyNear),
    busNotRunning: Boolean(dto.notifyNotRunning),
    announcements: dto.notifyAnnouncements ?? true,
  };
}

export function prefsKeyToPatch(
  key: keyof NotificationPrefs,
  value: boolean
): Partial<NotificationPrefsResponse> {
  if (key === "busStarted") return { notifyStarted: value };
  if (key === "busNearStop") return { notifyNear: value };
  if (key === "announcements") return { notifyAnnouncements: value };
  return { notifyNotRunning: value };
}

export type OptimisticToggleResult =
  | { ok: true; next: NotificationPrefs }
  | { ok: false; next: NotificationPrefs; error: unknown };

/**
 * Applies an optimistic notification preference toggle and rolls back to
 * `previous` if the backend PATCH fails.
 */
export async function applyOptimisticPrefsToggle(
  previous: NotificationPrefs,
  key: keyof NotificationPrefs,
  persist: (
    patch: Partial<NotificationPrefsResponse>
  ) => Promise<NotificationPrefsResponse>
): Promise<OptimisticToggleResult> {
  const optimisticNext: NotificationPrefs = {
    ...previous,
    [key]: !previous[key],
  };

  try {
    const updated = await persist(prefsKeyToPatch(key, optimisticNext[key]));
    return { ok: true, next: prefsFromApi(updated) };
  } catch (error) {
    return { ok: false, next: previous, error };
  }
}
