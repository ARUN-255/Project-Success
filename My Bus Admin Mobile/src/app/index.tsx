import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { loginAdmin, requestAdminAccess } from "@/api/auth";
import { ApiError } from "@/api/client";
import { colors, radii, spacing } from "@/theme";
import { getToken, saveSession } from "@/utils/session";

export default function LoginScreen() {
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<"login" | "request">("login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getToken()
      .then((tok) => {
        if (active && tok) {
          router.replace("/(tabs)");
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogin() {
    setError(null);
    setNotice(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await loginAdmin({ email: email.trim(), password });
      await saveSession(res.token, {
        adminId: res.adminId,
        name: res.name,
        email: res.email,
        role: res.role,
        collegeId: res.collegeId,
      });
      router.replace("/(tabs)");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestAccess() {
    setError(null);
    setNotice(null);
    if (inviteCode.trim().length !== 6 || !name.trim() || !email.trim() || password.length < 8) {
      setError("Enter the 6-character code, your name, email, and an 8+ char password.");
      return;
    }
    setSubmitting(true);
    try {
      await requestAdminAccess({
        inviteCode: inviteCode.trim().toUpperCase(),
        name: name.trim(),
        email: email.trim(),
        password,
      });
      setNotice("Request submitted. An owner will review and approve it.");
      setMode("login");
      setInviteCode("");
      setPassword("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit request.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checking) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.goldenYellow} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <Text style={styles.badge}>ADMIN CONSOLE</Text>
          <Text style={styles.title}>My Bus Admin</Text>
          <Text style={styles.subtitle}>
            Live fleet monitoring, alerts, and college transport operations.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeBtn, mode === "login" && styles.modeBtnActive]}
              onPress={() => {
                setMode("login");
                setError(null);
              }}
            >
              <Text style={[styles.modeText, mode === "login" && styles.modeTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeBtn, mode === "request" && styles.modeBtnActive]}
              onPress={() => {
                setMode("request");
                setError(null);
              }}
            >
              <Text style={[styles.modeText, mode === "request" && styles.modeTextActive]}>
                Request Access
              </Text>
            </TouchableOpacity>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
          {notice ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          ) : null}

          {mode === "request" ? (
            <>
              <Text style={styles.label}>6-Character Invite Code</Text>
              <TextInput
                style={styles.input}
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="characters"
                maxLength={6}
                placeholder="ABC123"
                placeholderTextColor={colors.textSecondary}
              />
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor={colors.textSecondary}
              />
            </>
          ) : null}

          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="admin@college.edu"
            placeholderTextColor={colors.textSecondary}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder={mode === "request" ? "Minimum 8 characters" : "Password"}
            placeholderTextColor={colors.textSecondary}
          />

          <TouchableOpacity
            style={[styles.primaryBtn, submitting && styles.disabledBtn]}
            disabled={submitting}
            onPress={mode === "login" ? handleLogin : handleRequestAccess}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.primaryBtnText}>
                {mode === "login" ? "Sign In" : "Submit Access Request"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.deepNavy,
  },
  root: { flex: 1, backgroundColor: colors.deepNavy },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.lg,
  },
  brand: { marginBottom: spacing.lg },
  badge: {
    color: colors.goldenYellow,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginBottom: spacing.xs,
  },
  title: { color: colors.white, fontSize: 34, fontWeight: "800" },
  subtitle: { color: "rgba(255,255,255,0.75)", fontSize: 14, marginTop: 6 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.card,
    padding: spacing.lg,
  },
  modeRow: {
    flexDirection: "row",
    backgroundColor: colors.softGrey,
    borderRadius: radii.pill,
    padding: 4,
    marginBottom: spacing.md,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.pill,
    alignItems: "center",
  },
  modeBtnActive: { backgroundColor: colors.deepNavy },
  modeText: { color: colors.textSecondary, fontWeight: "700", fontSize: 13 },
  modeTextActive: { color: colors.white },
  label: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 6,
    marginTop: spacing.sm,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.textPrimary,
    backgroundColor: colors.softGrey,
    fontSize: 15,
  },
  errorBox: {
    backgroundColor: colors.errorBg,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: spacing.xs,
  },
  errorText: { color: colors.error, fontSize: 13, fontWeight: "600" },
  noticeBox: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: spacing.xs,
  },
  noticeText: { color: "#065F46", fontSize: 13, fontWeight: "600" },
  primaryBtn: {
    backgroundColor: colors.deepOrange,
    borderRadius: radii.button,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: spacing.lg,
  },
  disabledBtn: { opacity: 0.6 },
  primaryBtnText: { color: colors.white, fontSize: 16, fontWeight: "800" },
});
