import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { stopBackgroundTracking } from "@/api/locationTask";
import { endTrip } from "@/api/trips";
import { SunriseBackground } from "@/components/SunriseBackground";
import { colors, fonts, radius, shadows, spacing } from "@/theme";

export default function EndTripScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tripId: string;
    name: string;
    busNumber: string;
    duration: string;
  }>();

  const tripId = Number(params.tripId);
  const [ending, setEnding] = useState(false);
  const [ended, setEnded] = useState(false);

  const handleConfirmEnd = async () => {
    setEnding(true);
    try {
      await endTrip(tripId);
    } catch {
      // stop local tracking even if offline or already ended
    } finally {
      await stopBackgroundTracking();
      setEnding(false);
      setEnded(true);
    }
  };

  if (ended) {
    return (
      <SunriseBackground>
        <StatusBar style="dark" />
        <SafeAreaView edges={["top"]} style={styles.summaryHeader}>
          <View style={styles.logoWrap}>
            <Image
              source={require("../../assets/images/logo.png")}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>
          <Text style={styles.summaryHeaderTitle}>Trip summary</Text>
        </SafeAreaView>

        <View style={styles.summarySheet}>
          <View style={styles.summaryCenter}>
            <View style={styles.checkCircle}>
              <Ionicons name="checkmark" size={38} color="#0F172A" />
            </View>
            <Text style={styles.completedTitle}>Trip completed!</Text>
            <Text style={styles.completedSub} numberOfLines={2}>
              Route {params.busNumber} • {params.name}
            </Text>

            <View style={styles.tilesRow}>
              <View style={styles.tile}>
                <Ionicons name="timer-outline" size={24} color="#EA580C" />
                <Text style={styles.tileValue}>{params.duration || "—"}</Text>
                <Text style={styles.tileLabel}>Duration</Text>
              </View>
              <View style={styles.tile}>
                <Ionicons name="bus-outline" size={24} color="#EA580C" />
                <Text style={styles.tileValue}>{params.busNumber}</Text>
                <Text style={styles.tileLabel}>Route</Text>
              </View>
            </View>
          </View>

          <SafeAreaView edges={["bottom"]} style={styles.summaryFooter}>
            <Pressable
              onPress={() => router.replace("/routes")}
              style={({ pressed }) => [styles.doneBtn, pressed && { opacity: 0.9 }]}
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </Pressable>
          </SafeAreaView>
        </View>
      </SunriseBackground>
    );
  }

  return (
    <View style={styles.backdrop}>
      <StatusBar style="light" />
      <View style={styles.confirmSheet}>
        <View style={styles.dragHandle} />
        <View style={styles.stopBadge}>
          <Ionicons name="stop-circle-outline" size={30} color="#E11D48" />
        </View>
        <Text style={styles.confirmTitle}>End this trip?</Text>
        <Text style={styles.confirmSub}>
          Students on Route {params.busNumber} will stop seeing live bus updates right away.
        </Text>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Duration</Text>
          <Text style={styles.infoValue}>{params.duration || "—"}</Text>
        </View>

        <View style={styles.btnRow}>
          <Pressable
            onPress={() => router.back()}
            disabled={ending}
            style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={handleConfirmEnd}
            disabled={ending}
            style={({ pressed }) => [styles.endBtn, pressed && { opacity: 0.9 }]}
          >
            {ending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.endBtnText}>End trip</Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "#3D3A6D",
    justifyContent: "flex-end",
  },
  confirmSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 28,
    alignItems: "center",
    gap: 12,
  },
  dragHandle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    marginBottom: 8,
  },
  stopBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: "#FFE4E6",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1E1B4B",
  },
  confirmSub: {
    fontSize: 14,
    color: "#475569",
    textAlign: "center",
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  infoRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFF7F2",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: 4,
  },
  infoLabel: {
    fontSize: 14,
    color: "#475569",
    fontWeight: "600",
  },
  infoValue: {
    fontSize: 15,
    color: "#1E1B4B",
    fontWeight: "800",
  },
  btnRow: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1E1B4B",
  },
  endBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: "#E11D48",
    alignItems: "center",
    justifyContent: "center",
  },
  endBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  summaryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  logoWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    padding: 4,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    ...shadows.soft,
  },
  logo: {
    width: "100%",
    height: "100%",
    borderRadius: 18,
  },
  summaryHeaderTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 20,
    color: "#1E1B4B",
  },
  summarySheet: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: 24,
    justifyContent: "space-between",
  },
  summaryCenter: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  checkCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  completedTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#1E1B4B",
  },
  completedSub: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    marginBottom: 8,
  },
  tilesRow: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
    maxWidth: 420,
  },
  tile: {
    flex: 1,
    backgroundColor: "#FFF7F2",
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: "center",
    gap: 6,
  },
  tileValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1E1B4B",
  },
  tileLabel: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
  },
  summaryFooter: {
    paddingVertical: 16,
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  doneBtn: {
    height: 52,
    borderRadius: 16,
    backgroundColor: "#FFB020",
    alignItems: "center",
    justifyContent: "center",
    ...shadows.soft,
  },
  doneBtnText: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1E1B4B",
  },
});
