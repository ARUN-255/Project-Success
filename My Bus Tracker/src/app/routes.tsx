import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { fetchRoutesWithBuses, type RouteWithBus } from "@/api/routes";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useLanguage } from "@/i18n";
import { colors, radius, spacing, typography } from "@/theme";

export default function RoutesScreen() {
  const router = useRouter();
  const { clearLanguage, t } = useLanguage();

  const [routes, setRoutes] = useState<RouteWithBus[]>([]);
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
        const data = await fetchRoutesWithBuses();
        setRoutes(data);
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

  const filteredRoutes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return routes;
    return routes.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.busNumber.toLowerCase().includes(q) ||
        r.registrationNumber.toLowerCase().includes(q)
    );
  }, [routes, search]);

  const handleChangeLanguage = async () => {
    await clearLanguage();
    router.replace("/language");
  };

  const handleLogout = async () => {
    await clearAuth();
    await GoogleSignin.signOut().catch(() => {});
    router.replace("/login");
  };

  const handleSelectRoute = (item: RouteWithBus) => {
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

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.topActions}>
          <Pressable onPress={handleChangeLanguage} style={styles.iconBtn}>
            <Ionicons name="language" size={20} color={colors.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => router.push("/report-bug")}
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
              data={filteredRoutes}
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
                    <Text style={styles.routeName} numberOfLines={1}>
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