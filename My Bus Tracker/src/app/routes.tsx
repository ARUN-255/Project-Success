import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { clearAuth } from "@/api/client";
import { deleteDriverAccount } from "@/api/auth";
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
import { DriverCard } from "@/components/DriverCard";
import { PrimaryButton } from "@/components/PrimaryButton";
import { StatusChip } from "@/components/StatusChip";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing } from "@/theme";
import { playTap } from "@/utils/feedback";

export default function RoutesScreen() {
  const router = useRouter();
  const { language, setLanguage, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [routes, setRoutes] = useState<RouteWithBus[]>([]);
  const [lastRouteId, setLastRouteId] = useState<number | null>(null);
  const [resumableTrip, setResumableTrip] = useState<ActiveTripMeta | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [deleteSecret, setDeleteSecret] = useState("");
  const [deleting, setDeleting] = useState(false);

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
    Promise.resolve().then(() => {
      void loadRoutes();
    });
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
      void checkResumable();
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
    await setLanguage(language === "ta" ? "en" : "ta");
  };

  const handleConfirmDeleteAccount = async () => {
    const secret = deleteSecret.trim();
    if (!secret) {
      Alert.alert(t("deleteAccountTitle"), t("deleteAccountPasswordPlaceholder"));
      return;
    }
    setDeleting(true);
    try {
      const payload = /^\d{6}$/.test(secret) ? { otpCode: secret } : { password: secret };
      await deleteDriverAccount(payload);
      await clearAuth();
      await GoogleSignin.signOut().catch(() => {});
      setShowDeleteModal(false);
      Alert.alert(t("deleteAccountDoneTitle"), t("deleteAccountDoneBody"));
      router.replace("/login");
    } catch (err) {
      Alert.alert(t("deleteAccountTitle"), err instanceof Error ? err.message : "Failed to delete account");
    } finally {
      setDeleting(false);
    }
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
    <SunriseBackground>
      <StatusBar style="light" />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.busIconBox}>
            <Image
              source={require("../../assets/images/logo.png")}
              style={{ width: "100%", height: "100%", borderRadius: radius.md }}
              resizeMode="contain"
            />
          </View>

          <View style={styles.topActions}>
            <Pressable
              onPress={() => {
                playTap();
                Alert.alert(
                  "About the Developer",
                  "Coming soon — developer details will be added here."
                );
              }}
              accessibilityRole="button"
              accessibilityLabel="About the developer"
              style={{
                height: 44,
                paddingHorizontal: 14,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                justifyContent: "center",
                alignItems: "center",
                ...shadows.soft,
              }}
            >
              <Text style={{ fontFamily: bodyFont, fontSize: 13, fontWeight: "700", color: colors.textPrimary }}>
                About the Developer
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                playTap();
                setShowSettings(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Settings"
              style={styles.iconBtn}
            >
              <Ionicons name="settings-outline" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>
        </View>

        <View style={{ gap: 2 }}>
          <Text
            numberOfLines={1}
            style={styles.headerTitle}
          >
            {(() => {
              const hr = new Date().getHours();
              return hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
            })()}
          </Text>
          <Text
            style={{
              fontFamily: bodyFont,
              fontSize: 15,
              color: colors.onBrand,
              opacity: 0.9,
            }}
          >
            {new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} • {t("chooseYourRoute")}
          </Text>
        </View>
      </SafeAreaView>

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
                <Text style={[styles.resumeTitle, { fontFamily: bodyFont }]}>
                  {t("resumeActiveTrip")}
                </Text>
                <Text
                  style={[styles.resumeSub, { fontFamily: bodyFont }]}
                  numberOfLines={1}
                >
                  {resumableTrip.name} • {t("busNoLabel")} :{" "}
                  {resumableTrip.busNumber}
                </Text>
              </View>
              <Ionicons name="arrow-forward-circle" size={34} color="#FFFFFF" />
            </Pressable>
          ) : null}

          <View style={styles.searchBox}>
            <Ionicons name="search" size={22} color={colors.textPrimary} />
            <TextInput
              style={[styles.searchInput, { fontFamily: bodyFont }]}
              value={search}
              onChangeText={setSearch}
              placeholder={t("searchYourRoute")}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {search.length > 0 ? (
              <Pressable onPress={() => setSearch("")} hitSlop={10}>
                <Ionicons
                  name="close-circle"
                  size={22}
                  color={colors.textMuted}
                />
              </Pressable>
            ) : null}
          </View>

          {loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={colors.sunriseStart} />
              <Text style={[styles.stateText, { fontFamily: bodyFont }]}>
                {t("loadingRoutes")}
              </Text>
            </View>
          ) : error ? (
            <View style={styles.centerState}>
              <View style={styles.errorBox}>
                <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                  {error}
                </Text>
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
                  colors={[colors.sunriseStart]}
                />
              }
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Text style={[styles.stateText, { fontFamily: bodyFont }]}>
                    {t("noRoutesFound")}
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isRemembered = item.id === lastRouteId;
                return (
                  <Pressable
                    onPress={() => handleSelectRoute(item)}
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <DriverCard highlighted={isRemembered} style={styles.routeCard}>
                      <View style={styles.cardTopRow}>
                        <View
                          style={[
                            styles.busBadge,
                            isRemembered && styles.busBadgeHighlighted,
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.busBadgeText,
                              isRemembered && styles.busBadgeTextHighlighted,
                            ]}
                          >
                            {item.busNumber}
                          </Text>
                        </View>

                        <StatusChip
                          label={
                            isRemembered
                              ? t("lastUsed")
                              : item.busType === "AC"
                              ? t("acLabel")
                              : t("nonAcLabel")
                          }
                          variant={isRemembered ? "ready" : "done"}
                        />
                      </View>

                      <Text
                        numberOfLines={2}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                        style={styles.routeName}
                      >
                        {item.name}
                      </Text>

                      <View style={styles.cardBottomRow}>
                        <View style={styles.regRow}>
                          <MaterialCommunityIcons
                            name="card-text-outline"
                            size={20}
                            color={colors.textSecondary}
                          />
                          <Text
                            style={[styles.regText, { fontFamily: bodyFont }]}
                          >
                            {item.registrationNumber}
                          </Text>
                        </View>

                        {item.photoUrl ? (
                          <Image
                            source={{ uri: item.photoUrl }}
                            style={styles.busThumb}
                            resizeMode="cover"
                          />
                        ) : null}
                      </View>
                    </DriverCard>
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      </View>

      <Modal visible={showDeleteModal} transparent statusBarTranslucent navigationBarTranslucent animationType="fade">
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 20, padding: 20, gap: 12 }}>
            <Text style={{ fontFamily: fonts.headingBold, fontSize: 20, color: colors.textPrimary }}>
              {t("deleteAccountTitle")}
            </Text>
            <Text style={{ fontFamily: bodyFont, fontSize: 15, color: colors.textSecondary }}>
              {t("deleteAccountBody")}
            </Text>
            <TextInput
              value={deleteSecret}
              onChangeText={setDeleteSecret}
              placeholder={t("deleteAccountPasswordPlaceholder")}
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              style={{
                borderWidth: 1.5,
                borderColor: colors.outlineVariant,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 12,
                fontSize: 16,
                color: colors.textPrimary,
              }}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={() => setShowDeleteModal(false)}
                disabled={deleting}
                style={{ flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.surfaceContainer, alignItems: "center" }}
              >
                <Text style={{ fontFamily: bodyFont, fontWeight: "700", color: colors.textPrimary }}>
                  {t("deleteAccountCancel")}
                </Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmDeleteAccount}
                disabled={deleting}
                style={{ flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: "#DC2626", alignItems: "center" }}
              >
                <Text style={{ fontFamily: bodyFont, fontWeight: "700", color: "#FFFFFF" }}>
                  {deleting ? "..." : t("deleteAccountConfirm")}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      {showSettings ? (
        <Pressable
          style={[StyleSheet.absoluteFill, { zIndex: 100, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", alignItems: "center", padding: 20 }]}
          onPress={() => setShowSettings(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 340, backgroundColor: "#FFFFFF", borderRadius: 20, padding: 20, gap: 10 }}
          >
            <Text style={{ fontFamily: fonts.headingBold, fontSize: 20, color: colors.textPrimary, marginBottom: 4 }}>
              Settings
            </Text>
            <Pressable
              onPress={() => {
                setShowSettings(false);
                handleChangeLanguage();
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surfaceContainer }}
            >
              <Ionicons name="language" size={20} color={colors.textPrimary} />
              <Text style={{ fontFamily: bodyFont, fontSize: 16, fontWeight: "600", color: colors.textPrimary }}>{language === "ta" ? "Switch to English" : "தமிழில் மாற்று (Tamil)"}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setShowSettings(false);
                router.push("/report-bug");
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surfaceContainer }}
            >
              <Ionicons name="bug-outline" size={20} color={colors.textPrimary} />
              <Text style={{ fontFamily: bodyFont, fontSize: 16, fontWeight: "600", color: colors.textPrimary }}>Report a bug</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setShowSettings(false);
                handleLogout();
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surfaceContainer }}
            >
              <Ionicons name="log-out-outline" size={20} color={colors.textPrimary} />
              <Text style={{ fontFamily: bodyFont, fontSize: 16, fontWeight: "600", color: colors.textPrimary }}>Log out</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setShowSettings(false);
                setDeleteSecret("");
                setShowDeleteModal(true);
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "#FEE2E2", marginTop: 4 }}
            >
              <Ionicons name="trash-outline" size={20} color="#DC2626" />
              <Text style={{ fontFamily: bodyFont, fontSize: 16, fontWeight: "600", color: "#DC2626" }}>{t("deleteAccountBtn")}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      ) : null}
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.md,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  busIconBox: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: 4,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
    ...shadows.sunrise,
  },
  topActions: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    justifyContent: "center",
    alignItems: "center",
    ...shadows.soft,
  },
  headerTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 30,
    lineHeight: 38,
    color: colors.onBrand,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.lg,
    alignItems: "center",
    ...shadows.sheet,
  },
  sheetInner: {
    width: "100%",
    maxWidth: 460,
    flex: 1,
  },
  resumeBanner: {
    backgroundColor: colors.liveBlue,
    borderRadius: radius.lg,
    minHeight: 68,
    padding: spacing.md,
    marginBottom: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    ...shadows.soft,
  },
  resumeLeft: {
    flex: 1,
  },
  resumeTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: colors.onLiveBlue,
  },
  resumeSub: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.liveBlueContainer,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.98 }],
  },
  searchBox: {
    marginBottom: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 56,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 18,
    color: colors.textPrimary,
  },
  listContent: {
    paddingTop: 6,
    paddingHorizontal: 6,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  routeCard: {
    gap: spacing.sm,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  busBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    maxWidth: "60%",
    flexShrink: 1,
  },
  busBadgeHighlighted: {
    backgroundColor: colors.surfaceContainerHigh,
  },
  busBadgeText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 22,
    color: colors.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  busBadgeTextHighlighted: {
    color: colors.brandPressed,
  },
  routeName: {
    fontFamily: fonts.headingBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.textPrimary,
  },
  cardBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  regRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  regText: {
    fontSize: 17,
    color: colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  busThumb: {
    width: 68,
    height: 46,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceContainer,
  },
  centerState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  stateText: {
    fontSize: 18,
    color: colors.textSecondary,
    textAlign: "center",
  },
  errorBox: {
    backgroundColor: colors.errorContainer,
    borderRadius: radius.md,
    padding: spacing.md,
    width: "100%",
  },
  errorText: {
    color: colors.onErrorContainer,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
});
