import * as Notifications from "expo-notifications";
import { type Href, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/i18n";
import {
  ensureBusUpdatesChannel,
  syncDeviceToken,
} from "./pushService";
import { resolveNotificationRoute, type PushRouteTarget } from "./routing";

export type ForegroundPushBanner = {
  id: string;
  title: string;
  body: string;
  target: PushRouteTarget;
};

const BANNER_AUTO_HIDE_MS = 4500;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export function usePushNotifications() {
  const router = useRouter();
  const { lang, isLoaded } = useLanguage();
  const [banner, setBanner] = useState<ForegroundPushBanner | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handledResponseIdsRef = useRef<Set<string>>(new Set());

  const navigateToTarget = useCallback(
    (target: PushRouteTarget) => {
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

  const dismissBanner = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setBanner(null);
  }, []);

  const handleBannerPress = useCallback(() => {
    if (!banner) return;
    const target = banner.target;
    dismissBanner();
    navigateToTarget(target);
  }, [banner, dismissBanner, navigateToTarget]);

  useEffect(() => {
    ensureBusUpdatesChannel().catch(() => {});
  }, []);

  // Re-register on app start (when logged in) and whenever language changes.
  useEffect(() => {
    if (!isLoaded) return;
    syncDeviceToken(lang).catch(() => {});
  }, [isLoaded, lang]);

  // Re-register when the native FCM token rotates.
  useEffect(() => {
    const sub = Notifications.addPushTokenListener((event) => {
      const nextToken =
        typeof event?.data === "string" ? event.data : undefined;
      syncDeviceToken(lang, { tokenOverride: nextToken }).catch(() => {});
    });
    return () => sub.remove();
  }, [lang]);

  // Foreground notification -> show in-app banner instead of duplicate system alert.
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((notification) => {
      const content = notification.request.content;
      const data =
        content.data && typeof content.data === "object"
          ? (content.data as Record<string, unknown>)
          : undefined;
      const target = resolveNotificationRoute(data);
      const id = notification.request.identifier || String(Date.now());

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setBanner({
        id,
        title: content.title ?? "",
        body: content.body ?? "",
        target,
      });
      timerRef.current = setTimeout(() => {
        setBanner(null);
        timerRef.current = null;
      }, BANNER_AUTO_HIDE_MS);
    });
    return () => {
      sub.remove();
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  // Notification tap (warm start + cold start).
  useEffect(() => {
    const handleResponse = (
      response: Notifications.NotificationResponse | null
    ) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (id && handledResponseIdsRef.current.has(id)) return;
      if (id) handledResponseIdsRef.current.add(id);

      const rawData = response.notification.request.content.data;
      const data =
        rawData && typeof rawData === "object"
          ? (rawData as Record<string, unknown>)
          : undefined;
      navigateToTarget(resolveNotificationRoute(data));
    };

    Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener(
      handleResponse
    );
    return () => sub.remove();
  }, [navigateToTarget]);

  return { banner, dismissBanner, handleBannerPress };
}
