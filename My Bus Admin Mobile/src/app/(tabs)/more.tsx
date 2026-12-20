import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import {
  adminApi,
  type AnnouncementItem,
  type BugReportItem,
  type TripHistoryItem,
} from "@/api/admin";
import { ApiError } from "@/api/client";
import { ScreenShell, SegmentedTabs, StatusPill } from "@/components/ScreenShell";
import { colors, spacing } from "@/theme";
import { unregisterAdminTokenBeforeLogout } from "@/push/pushService";
import { clearSession, getAdminSession, type AdminSession } from "@/utils/session";

export default function MoreScreen() {
  const [tab, setTab] = useState<"news" | "trips" | "bugs" | "account">("news");
  const [session, setSession] = useState<AdminSession | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [history, setHistory] = useState<TripHistoryItem[]>([]);
  const [bugs, setBugs] = useState<BugReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [titleEn, setTitleEn] = useState("");
  const [bodyEn, setBodyEn] = useState("");

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError(null);
    try {
      const [me, newsList, tripList, bugList] = await Promise.all([
        getAdminSession(),
        adminApi.listAnnouncements(),
        adminApi.listTripHistory(),
        adminApi.listBugReports(),
      ]);
      setSession(me);
      setAnnouncements(newsList);
      setHistory(tripList);
      setBugs(bugList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function handlePublish() {
    if (!titleEn.trim() || !bodyEn.trim()) {
      setError("Enter both title and message.");
      return;
    }
    setError(null);
    try {
      const created = await adminApi.createAnnouncement({
        titleEn: titleEn.trim(),
        bodyEn: bodyEn.trim(),
      });
      setAnnouncements((prev) => [created, ...prev]);
      setTitleEn("");
      setBodyEn("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not post announcement.");
    }
  }

  async function handleDeleteAnnouncement(id: number) {
    try {
      await adminApi.deleteAnnouncement(id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete announcement.");
    }
  }

  async function handleSignOut() {
    await unregisterAdminTokenBeforeLogout();
    await clearSession();
    router.replace("/");
  }

  return (
    <ScreenShell
      title="More"
      subtitle={session?.email ?? "Admin Console"}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      error={error}
    >
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { key: "news", label: "News" },
          { key: "trips", label: "Trips" },
          { key: "bugs", label: "Bugs" },
          { key: "account", label: "Me" },
        ]}
      />

      {tab === "news" ? (
        <>
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>New Announcement</Text>
            <TextInput
              style={styles.input}
              value={titleEn}
              onChangeText={setTitleEn}
              placeholder="Title (English)"
              placeholderTextColor={colors.textSecondary}
            />
            <TextInput
              style={[styles.input, { marginTop: spacing.sm, minHeight: 70 }]}
              value={bodyEn}
              onChangeText={setBodyEn}
              multiline
              placeholder="Message"
              placeholderTextColor={colors.textSecondary}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={() => void handlePublish()}>
              <Text style={styles.primaryBtnText}>Publish Announcement</Text>
            </TouchableOpacity>
          </View>

          {announcements.map((a) => (
            <View key={a.id} style={styles.card}>
              <Text style={styles.cardTitle}>{a.titleEn}</Text>
              <Text style={styles.meta}>{a.bodyEn}</Text>
              <TouchableOpacity
                style={styles.dangerOutline}
                onPress={() => void handleDeleteAnnouncement(a.id)}
              >
                <Text style={styles.dangerText}>Delete</Text>
              </TouchableOpacity>
            </View>
          ))}
        </>
      ) : tab === "trips" ? (
        history.map((t) => (
          <View key={t.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>
                {t.routeName ?? `Route #${t.routeId}`}
              </Text>
              <StatusPill label={t.status} tone={t.status === "RUNNING" ? "ok" : "neutral"} />
            </View>
            <Text style={styles.meta}>
              {t.busNumber ?? "—"} · {t.tripType}
              {t.endReason ? ` · ${t.endReason}` : ""}
            </Text>
          </View>
        ))
      ) : tab === "bugs" ? (
        bugs.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.meta}>No bug reports submitted.</Text>
          </View>
        ) : (
          bugs.map((b) => (
            <View key={b.id} style={styles.card}>
              <Text style={styles.cardTitle}>{b.title ?? b.category ?? `Bug #${b.id}`}</Text>
              <Text style={styles.meta}>{b.description}</Text>
            </View>
          ))
        )
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{session?.name ?? "Admin"}</Text>
          <Text style={styles.meta}>{session?.email ?? "—"}</Text>
          <Text style={styles.meta}>Role: {session?.role ?? "—"}</Text>
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.error, marginTop: spacing.lg }]}
            onPress={() => void handleSignOut()}
          >
            <Text style={styles.primaryBtnText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  formCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  formTitle: { color: colors.deepNavy, fontSize: 14, fontWeight: "800", marginBottom: spacing.sm },
  input: {
    backgroundColor: colors.softGrey,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.textPrimary,
  },
  primaryBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.deepOrange,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: { color: colors.white, fontWeight: "800", fontSize: 14 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { color: colors.textPrimary, fontSize: 15, fontWeight: "700" },
  meta: { color: colors.textSecondary, fontSize: 13, marginTop: 4 },
  dangerOutline: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    borderRadius: 10,
    paddingVertical: 7,
    alignItems: "center",
  },
  dangerText: { color: colors.error, fontSize: 13, fontWeight: "700" },
});
