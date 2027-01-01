import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { changeDriverPassword } from "@/api/auth";
import { ApiError, clearAuth } from "@/api/client";
import { DriverCard } from "@/components/DriverCard";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing } from "@/theme";

const DOB_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function formatDobInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

function isValidDob(value: string): boolean {
  if (!DOB_REGEX.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return false;
  return dt <= new Date();
}

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];


export default function ChangePasswordScreen() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [dob, setDob] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickYear, setPickYear] = useState(1995);
  const [pickMonth, setPickMonth] = useState(0);
  const [pickDay, setPickDay] = useState(1);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
      return () => sub.remove();
    }, [])
  );

  const handleSubmit = async () => {
    setError(null);
    const cleanDob = dob.trim();
    if (!isValidDob(cleanDob)) {
      setError("Invalid date of birth. Please enter a valid date (YYYY-MM-DD).");
      return;
    }
    if (!oldPassword) {
      setError(t("invalidCredentials"));
      return;
    }
    if (newPassword.length < 8) {
      setError(t("passwordTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("passwordMismatch"));
      return;
    }

    setSubmitting(true);
    try {
      await changeDriverPassword({
        dob: cleanDob,
        oldPassword,
        newPassword,
      });
      // Backend bumps tokenVersion on password change, so clear auth and re-login
      await clearAuth();
      router.replace({
        pathname: "/login",
        params: { notice: "password-changed" },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 0) {
          setError(t("noNetwork"));
        } else if (
          err.status === 429 &&
          err.message.toLowerCase().includes("account locked")
        ) {
          setError(t("accountLocked"));
        } else if (err.status === 429) {
          setError(t("tooManyAttempts"));
        } else if (err.status === 400 || err.status === 401) {
          const msg = (err.message || "").toLowerCase();
          if (msg.includes("dob") || msg.includes("birth")) {
            setError("Date of birth didn't match our records.");
          } else {
            setError(err.message || "Current password didn't match.");
          }
        } else if (err.message) {
          setError(err.message);
        } else {
          setError(t("genericError"));
        }
      } else {
        setError(t("genericError"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SunriseBackground>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <SafeAreaView edges={["top"]} style={styles.header}>
            <Text style={styles.title}>{t("changePasswordTitle")}</Text>
            <Text style={[styles.subtitle, { fontFamily: bodyFont }]}>
              {t("changePasswordSubtitle")}
            </Text>
          </SafeAreaView>

          <View style={styles.sheet}>
            <View style={styles.sheetInner}>
              <DriverCard highlighted style={styles.card}>
                <View style={styles.field}>
                  <Text style={[styles.label, { fontFamily: bodyFont }]}>
                    {t("dobLabel")}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <TextInput
                      style={[styles.input, { fontFamily: bodyFont, flex: 1 }]}
                      value={dob}
                      onChangeText={(val) => setDob(formatDobInput(val))}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      maxLength={10}
                    />
                    <Pressable
                      onPress={() => {
                        if (isValidDob(dob)) {
                          const [y, m, d] = dob.split("-").map(Number);
                          setPickYear(y);
                          setPickMonth(m - 1);
                          setPickDay(d);
                        }
                        setShowDatePicker(true);
                      }}
                      style={{
                        height: 52,
                        width: 52,
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: colors.outlineVariant,
                        backgroundColor: colors.surfaceVariant,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                      accessibilityLabel="Choose date of birth"
                    >
                      <Ionicons name="calendar-outline" size={22} color={colors.sunriseStart} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { fontFamily: bodyFont }]}>
                    {t("oldPasswordLabel")}
                  </Text>
                  <TextInput
                    style={[styles.input, { fontFamily: bodyFont }]}
                    value={oldPassword}
                    onChangeText={setOldPassword}
                    placeholder={t("passwordPlaceholder")}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { fontFamily: bodyFont }]}>
                    {t("newPasswordLabel")}
                  </Text>
                  <TextInput
                    style={[styles.input, { fontFamily: bodyFont }]}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder={t("passwordPlaceholder")}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { fontFamily: bodyFont }]}>
                    {t("confirmPasswordLabel")}
                  </Text>
                  <TextInput
                    style={[styles.input, { fontFamily: bodyFont }]}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder={t("passwordPlaceholder")}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry
                  />
                </View>

                {error ? (
                  <View style={styles.errorBox}>
                    <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                      {error}
                    </Text>
                  </View>
                ) : null}

                <PrimaryButton
                  label={t("updatePasswordBtn")}
                  onPress={handleSubmit}
                  loading={submitting}
                />
              </DriverCard>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <Modal visible={showDatePicker} transparent animationType="fade" onRequestClose={() => setShowDatePicker(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: 20 }}>
          <View style={{ width: "100%", maxWidth: 360, backgroundColor: "#fff", borderRadius: 16, padding: 20, gap: 16 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: colors.textPrimary }}>Select Date of Birth</Text>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Pressable onPress={() => setPickYear((y) => Math.max(1940, y - 1))}><Ionicons name="chevron-back" size={24} color={colors.textPrimary} /></Pressable>
              <Text style={{ fontSize: 16, fontWeight: "600" }}>{pickYear}</Text>
              <Pressable onPress={() => setPickYear((y) => Math.min(new Date().getFullYear(), y + 1))}><Ionicons name="chevron-forward" size={24} color={colors.textPrimary} /></Pressable>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
              {MONTHS.map((mName, idx) => (
                <Pressable
                  key={mName}
                  onPress={() => setPickMonth(idx)}
                  style={{
                    paddingVertical: 6,
                    paddingHorizontal: 10,
                    borderRadius: 8,
                    backgroundColor: pickMonth === idx ? colors.sunriseStart : "#F3F4F6",
                  }}
                >
                  <Text style={{ color: pickMonth === idx ? "#fff" : colors.textPrimary, fontWeight: "600", fontSize: 13 }}>{mName}</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
              {Array.from({ length: new Date(pickYear, pickMonth + 1, 0).getDate() }, (_, i) => i + 1).map((d) => (
                <Pressable
                  key={d}
                  onPress={() => setPickDay(d)}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: pickDay === d ? colors.sunriseStart : "#F3F4F6",
                  }}
                >
                  <Text style={{ color: pickDay === d ? "#fff" : colors.textPrimary, fontWeight: "600", fontSize: 13 }}>{d}</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 12 }}>
              <Pressable onPress={() => setShowDatePicker(false)} style={{ padding: 10 }}>
                <Text style={{ color: colors.textMuted, fontWeight: "600" }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const mm = String(pickMonth + 1).padStart(2, "0");
                  const dd = String(pickDay).padStart(2, "0");
                  const val = `${pickYear}-${mm}-${dd}`;
                  setDob(val);
                  setShowDatePicker(false);
                }}
                style={{ paddingVertical: 10, paddingHorizontal: 16, backgroundColor: colors.sunriseStart, borderRadius: 8 }}
              >
                <Text style={{ color: "#fff", fontWeight: "700" }}>Done</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1 },
  header: {
    alignItems: "center",
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.xs,
  },
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 28,
    lineHeight: 36,
    color: colors.onBrand,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: "rgba(255,255,255,0.92)",
    textAlign: "center",
    maxWidth: 360,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    alignItems: "center",
    ...shadows.sheet,
  },
  sheetInner: { width: "100%", maxWidth: 420 },
  card: { gap: spacing.md },
  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  input: {
    minHeight: 50,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    color: colors.textPrimary,
  },
  errorBox: {
    backgroundColor: colors.errorContainer,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.onErrorContainer,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
    textAlign: "center",
  },
});
