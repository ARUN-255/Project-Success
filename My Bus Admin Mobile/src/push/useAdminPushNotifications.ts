import * as Notifications from "expo-notifications";
import { type Href, useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { getLanguage } from "@/i18n";
import {
  ensureAdminAlertsChannel,
  requestAdminNotificationPermission,
  syncAdminDeviceToken,
} from "./pushService";
import {
  resolveAdminNotificationRoute,
  type AdminPushRouteTarget,
} from "./routing";

export function useAdminPushNotifications() {
  const router = useRouter();
  const handledIdsRef = useRef<Set<string>>(new Set());

  const navigateToTarget = useCallback(
    (target: AdminPushRouteTarget) => {
      if (target.params && Object.keys(target.params).length > 0) {
        router.push({
          pathname: target.pathname,
          params: target.params,
        } as unknown as Href);
      } else {
        router.push(target.pathname as Href);
      }
    },
    [router]
  );

  useEffect(() => {
    void ensureAdminAlertsChannel().catch(() => {});
    void requestAdminNotificationPermission()
      .then((granted) => {
        if (granted) {
          return syncAdminDeviceToken(getLanguage());
        }
        return undefined;
      })
      .catch(() => {});
  }, []);

  // Re-register on native FCM token rotation.
  useEffect(() => {
    const sub = Notifications.addPushTokenListener((event) => {
      const nextToken =
        typeof event?.data === "string" ? event.data : undefined;
      void syncAdminDeviceToken(getLanguage(), {
        tokenOverride: nextToken,
      }).catch(() => {});
    });
    return () => sub.remove();
  }, []);

  // Route notification taps (cold start + warm start).
  useEffect(() => {
    const handleResponse = (
      response: Notifications.NotificationResponse | null
    ) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (id && handledIdsRef.current.has(id)) return;
      if (id) handledIdsRef.current.add(id);

      const rawData = response.notification.request.content.data;
      const data =
        rawData && typeof rawData === "object"
          ? (rawData as Record<string, unknown>)
          : undefined;
      navigateToTarget(resolveAdminNotificationRoute(data));
    };

    Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener(
      handleResponse
    );
    return () => sub.remove();
  }, [navigateToTarget]);
}
