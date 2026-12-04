import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { clearAuth } from "@/api/client";
import {
  type ActiveTripMeta,
  clearActiveTripMeta,
  getActiveTripMeta,
} from "@/api/locationTask";
import {
  fetchRoutesWithBuses,
  getLastRouteId,
  type RouteWithBus,
} from "@/api/routes";
import { getActiveTrip } from "@/api/trips";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useLanguage } from "@/i18n";
import { colors, radius, spacing, typography } from "@/theme";
import { playTap } from "@/utils/feedback";

export default function RoutesScreen() {
  const router = useRouter();
  const { clearLanguage, t } = useLanguage();

  const [routes, setRoutes] = useState<RouteWithBus[]>([]);
  const [lastRouteId, setLastRouteId] = useState<number | null>(null);
  const [resumableTrip, setResumableTrip] = useState<ActiveTripMeta | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRoutes = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const [data, lastId] = await Promise.all([
          fetchRoutesWithBuses(),
          getLastRouteId(),
        ]);
        setRoutes(data);
        setLastRouteId(lastId);
      } catch {
        setError(t("noNetwork"));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [t]
  );

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const checkResumable = async () => {
        const meta = await getActiveTripMeta();
        if (!meta || !active) {
          if (active) setResumableTrip(null);
          return;
        }
        try {
          const live = await getActiveTrip(meta.routeId);
          if (active && live && live.id === meta.tripId) {
            setResumableTrip(meta);
          } else {
            await clearActiveTripMeta();
            if (active) setResumableTrip(null);
          }
        } catch {
          if (active) setResumableTrip(meta);
        }
      };
      checkResumable();
      return () => {
        active = false;
      };
    }, [])
  );

  const sortedAndFilteredRoutes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = !q
      ? routes
      : routes.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.busNumber.toLowerCase().includes(q) ||
            r.registrationNumber.toLowerCase().includes(q)
        );
    if (!lastRouteId) return base;
    return [...base].sort((a, b) =>
      a.id === lastRouteId ? -1 : b.id === lastRouteId ? 1 : 0
    );
  }, [routes, search, lastRouteId]);

  const handleChangeLanguage = async () => {
    playTap();
    await clearLanguage();
    router.replace("/language");
  };

  const handleLogout = async () => {
    playTap();
    await clearAuth();
    await GoogleSignin.signOut().catch(() => {});
    router.replace("/login");
  };

  const handleSelectRoute = (item: RouteWithBus) => {
    playTap();
    router.push({
      pathname: "/start-trip",
      params: {
        routeId: String(item.id),
        name: item.name,
        busNumber: item.busNumber,
        busType: item.busType,
        registrationNumber: item.registrationNumber,
        photoUrl: item.photoUrl ?? "",
      },
    });
  };

  const handleResumeTrip = () => {
    if (!resumableTrip) return;
    playTap();
    router.replace({
      pathname: "/trip",
      params: {
        tripId: String(resumableTrip.tripId),
        routeId: String(resumableTrip.routeId),
        name: resumableTrip.name,
        busNumber: resumableTrip.busNumber,
        tripType: resumableTrip.tripType,
        startedAt: resumableTrip.startedAt,
      },
    });
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.topActions}>
          <Pressable onPress={handleChangeLanguage} style={styles.iconBtn}>
            <Ionicons name="language" size={20} color={colors.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => {
              playTap();
              router.push("/report-bug");
            }}
            style={styles.iconBtn}
          >
            <Ionicons name="bug-outline" size={20} color={colors.textPrimary} />
          </Pressable>
          <Pressable onPress={handleLogout} style={styles.iconBtn}>
            <Ionicons
              name="log-out-outline"
              size={20}
              color={colors.textPrimary}
            />
          </Pressable>
        </View>

        <View style={styles.headerCard}>
          <Text style={styles.headerTitle}>{t("chooseYourRoute")}</Text>
          <MaterialCommunityIcons
            name="map-marker-path"
            size={36}
            color={colors.textPrimary}
          />
        </View>
      </View>

      <View style={styles.sheet}>
        <View style={styles.sheetInner}>
          {resumableTrip ? (
            <Pressable
              onPress={handleResumeTrip}
              style={({ pressed }) => [
                styles.resumeBanner,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.resumeLeft}>
                <Text style={styles.resumeTitle}>{t("resumeActiveTrip")}</Text>
                <Text style={styles.resumeSub} numberOfLines={1}>
                  {resumableTrip.name} • {t("busNoLabel")} : {resumableTrip.busNumber}
                </Text>
              </View>
              <Ionicons name="arrow-forward-circle" size={32} color="#FFFFFF" />
            </Pressable>
          ) : null}

          <View style={styles.searchBox}>
            <Ionicons name="search" size={22} color={colors.textPrimary} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={t("searchYourRoute")}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {search.length > 0 ? (
              <Pressable onPress={() => setSearch("")} hitSlop={8}>
                <Ionicons
                  name="close-circle"
                  size={20}
                  color={colors.textMuted}
                />
              </Pressable>
            ) : null}
          </View>

          {loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={colors.brand} />
              <Text style={styles.stateText}>{t("loadingRoutes")}</Text>
            </View>
          ) : error ? (
            <View style={styles.centerState}>
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
              <PrimaryButton label={t("retry")} onPress={() => loadRoutes()} />
            </View>
          ) : (
            <FlatList
              data={sortedAndFilteredRoutes}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => loadRoutes(true)}
                  colors={[colors.brand]}
                />
              }
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Text style={styles.stateText}>{t("noRoutesFound")}</Text>
                </View>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => handleSelectRoute(item)}
                  style={({ pressed }) => [
                    styles.routeCard,
                    pressed && styles.routeCardPressed,
                  ]}
                >
                  <Image
                    source={
                      item.photoUrl
                        ? { uri: item.photoUrl }
                        : require("../../assets/images/logo.png")
                    }
                    style={styles.busPhoto}
                    resizeMode="cover"
                  />

                  <View style={styles.routeInfo}>
                    {item.id === lastRouteId ? (
                      <View style={styles.lastUsedPill}>
                        <Text style={styles.lastUsedText}>{t("lastUsed")}</Text>
                      </View>
                    ) : null}
                    <Text style={styles.routeName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={styles.metaText}>
                      {t("busNoLabel")} : {item.busNumber}
                    </Text>
                    <Text style={styles.metaText}>
                      {t("busTypeLabel")} :{" "}
                      {item.busType === "AC" ? t("acLabel") : t("nonAcLabel")}
                    </Text>
                    <Text style={styles.metaText}>
                      {t("regNoLabel")} : {item.registrationNumber}
                    </Text>
                  </View>
                </Pressable>
              )}
            />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brand,
  },
  header: {
    paddingTop: 40,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.md,
    alignItems: "center",
  },
  topActions: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    elevation: 2,
  },
  headerTitle: {
    ...typography.title,
    color: colors.textPrimary,
    flex: 1,
    marginRight: spacing.sm,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    alignItems: "center",
  },
  sheetInner: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
  },
  resumeBanner: {
    backgroundColor: colors.success,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  resumeLeft: {
    flex: 1,
  },
  resumeTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  resumeSub: {
    fontSize: 13,
    fontWeight: "600",
    color: "#ECFDF5",
    marginTop: 2,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 52,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    color: colors.textPrimary,
  },
  listContent: {
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  routeCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    borderRadius: 18,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    gap: spacing.md,
  },
  routeCardPressed: {
    backgroundColor: colors.surfacePressed,
    transform: [{ scale: 0.98 }],
  },
  busPhoto: {
    width: 100,
    height: 76,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  routeInfo: {
    flex: 1,
    gap: 2,
  },
  lastUsedPill: {
    alignSelf: "flex-start",
    backgroundColor: "#FEF3C7",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 2,
  },
  lastUsedText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#B45309",
  },
  routeName: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.textPrimary,
    marginBottom: 2,
  },
  metaText: {
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: "500",
  },
  centerState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  stateText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  errorBox: {
    backgroundColor: colors.errorBg,
    borderRadius: radius.sm,
    padding: spacing.md,
    width: "100%",
  },
  errorText: {
    color: colors.error,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
  },
});