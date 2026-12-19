import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { LinearGradient } from "expo-linear-gradient";
import { type Href, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Linking,
  TextInput,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { ApiError } from "@/api/client";
import { deleteMyAccountApi, logoutAllDevices, setMyShareLocation } from "@/api/me";
import { unregisterDeviceTokenBeforeLogout } from "@/push/pushService";
import {
  clearSession,
  getStudent,
  updateStudentSession,
  type StudentSession,
} from "@/api/session";
import { BottomTabBar } from "@/components/BottomTabBar";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import {
  colors,
  fonts,
  gradients,
  radii,
  shadows,
  spacing,
  typography,
} from "@/theme";
import {
  getShareLocationPref,
  hasSeenShareExplainer,
  markShareExplainerSeen,
  setShareLocationPref,
} from "@/utils/settings";

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "ST";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function ProfileScreen() {
  const router = useRouter();
  const { lang, setLanguage, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [student, setStudent] = useState<StudentSession | null>(null);
  const [shareLoc, setShareLoc] = useState(false);
  const [savingShare, setSavingShare] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const [showShareExplainer, setShowShareExplainer] = useState(false);
  const [showDeniedModal, setShowDeniedModal] = useState(false);
  const [showTripModal, setShowTripModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteOtp, setDeleteOtp] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [accountDeletedDone, setAccountDeletedDone] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getStudent(), getShareLocationPref()]).then(
        ([sess, localShare]) => {
          if (!active) return;
          setStudent(sess);
          setShareLoc(sess?.shareLocationAllowed ?? localShare);
        }
      );
      return () => {
        active = false;
      };
    }, [])
  );

  const enableShareLocation = async () => {
    setShareError(null);
    setSavingShare(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setShowDeniedModal(true);
        return;
      }
      const me = await setMyShareLocation(true);
      await setShareLocationPref(true);
      await updateStudentSession({
        regNo: me.regNo,
        shareLocationAllowed: me.shareLocationAllowed,
      });
      setStudent((prev) =>
        prev
          ? {
              ...prev,
              regNo: me.regNo,
              shareLocationAllowed: me.shareLocationAllowed,
            }
          : prev
      );
      setShareLoc(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setShareError(t("trackNoInternetSub"));
      } else {
        setShareError(t("shareLocError"));
      }
    } finally {
      setSavingShare(false);
    }
  };

  const handleToggleShare = async (nextVal: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShareError(null);

    if (!nextVal) {
      setSavingShare(true);
      try {
        const me = await setMyShareLocation(false);
        await setShareLocationPref(false);
        await updateStudentSession({
          regNo: me.regNo,
          shareLocationAllowed: false,
        });
        setShareLoc(false);
      } catch (err) {
        if (err instanceof ApiError && err.status === 0) {
          setShareError(t("trackNoInternetSub"));
        } else {
          setShareError(t("shareLocError"));
        }
      } finally {
        setSavingShare(false);
      }
      return;
    }

    const seen = await hasSeenShareExplainer();
    if (!seen) {
      setShowShareExplainer(true);
      return;
    }
    await enableShareLocation();
  };

  const handleLogoutAllDevices = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await logoutAllDevices();
    } catch {
      // Proceed with local logout even if network call fails
    }
    await unregisterDeviceTokenBeforeLogout();
    await clearSession();
    await setShareLocationPref(false);
    if (router.canDismiss()) {
      router.dismissAll();
    }
    router.replace("/college");
  };

  const handleConfirmDeleteAccount = async () => {
    if (!deleteOtp.trim()) {
      Alert.alert(t("deleteAccountTitle"), "Enter your 6-digit OTP code to confirm.");
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setDeletingAccount(true);
    try {
      await deleteMyAccountApi({ otpCode: deleteOtp.trim() });
      await unregisterDeviceTokenBeforeLogout();
      await clearSession();
      await setShareLocationPref(false);
      setShowDeleteModal(false);
      setAccountDeletedDone(true);
    } catch (err) {
      Alert.alert(t("deleteAccountTitle"), err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleConfirmLogout = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShowLogoutModal(false);
    await unregisterDeviceTokenBeforeLogout();
    await clearSession();
    await setShareLocationPref(false);
    if (router.canDismiss()) {
      router.dismissAll();
    }
    router.replace("/college");
  };

  const displayName = student?.name ?? "Student";
  const regOrEmail = student?.regNo || student?.email || "";

  return (
    <View style={styles.screen}>
      <View style={styles.headerWrap}>
        <SunriseBackground>{null}</SunriseBackground>
        <SafeAreaView edges={["top"]} style={styles.headerContent}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(displayName)}</Text>
          </View>
          <Text style={styles.studentName}>{displayName}</Text>
          {regOrEmail ? (
            <Text style={[styles.metaText, { fontFamily: bodyFont }]}>
              {regOrEmail}
            </Text>
          ) : null}
          {student?.collegeName ? (
            <Text style={[styles.collegeText, { fontFamily: bodyFont }]}>
              {student.collegeName}
            </Text>
          ) : null}
        </SafeAreaView>
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          showsVerticalScrollIndicator={false}
        >
          {shareError ? (
            <View style={styles.errorBox}>
              <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                {shareError}
              </Text>
            </View>
          ) : null}

          <View style={styles.menuCard}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowTripModal(true);
              }}
              style={styles.menuRow}
            >
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{t("profileMyRoute")}</Text>
                <Text style={[styles.rowSub, { fontFamily: bodyFont }]}>
                  {t("profileMyRouteSub")}
                </Text>
              </View>
              <ChevronRight />
            </Pressable>

            <View style={styles.divider} />

            <View style={styles.menuRow}>
              <Text style={[styles.rowTitle, { flex: 1 }]}>
                {t("profileLanguage")}
              </Text>
              <View style={styles.langPill}>
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setLanguage("en");
                  }}
                  style={[
                    styles.langOption,
                    lang === "en" && styles.langOptionActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.langText,
                      lang === "en" && styles.langTextActive,
                    ]}
                  >
                    EN
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setLanguage("ta");
                  }}
                  style={[
                    styles.langOption,
                    lang === "ta" && styles.langOptionActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.langText,
                      lang === "ta" && styles.langTextActive,
                    ]}
                  >
                    தமிழ்
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.menuRow}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{t("profileShareLocation")}</Text>
                <Text style={[styles.rowSub, { fontFamily: bodyFont }]}>
                  {t("profileShareLocationSub")}
                </Text>
              </View>
              <Switch
                value={shareLoc}
                disabled={savingShare}
                onValueChange={handleToggleShare}
                trackColor={{ false: "#D8D4EB", true: colors.deepOrange }}
                thumbColor={colors.white}
              />
            </View>

            <View style={styles.divider} />

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push("/notifications" as Href);
              }}
              style={styles.menuRow}
            >
              <Text style={[styles.rowTitle, { flex: 1 }]}>
                {t("profileNotifications")}
              </Text>
              <ChevronRight />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push("/bug-report" as Href);
              }}
              style={styles.menuRow}
            >
              <Text style={[styles.rowTitle, { flex: 1 }]}>
                {t("profileReportBug")}
              </Text>
              <ChevronRight />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowAboutModal(true);
              }}
              style={styles.menuRow}
            >
              <Text style={[styles.rowTitle, { flex: 1 }]}>
                {t("profileAbout")}
              </Text>
              <ChevronRight />
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowLogoutModal(true);
            }}
            style={styles.logoutBtn}
          >
            <Text style={[styles.logoutBtnText, { fontFamily: bodyFont }]}>
              {t("profileLogout")}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleLogoutAllDevices}
            style={styles.logoutAllBtn}
          >
            <Text style={[styles.logoutAllBtnText, { fontFamily: bodyFont }]}>
              {t("profileLogoutAll")}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setDeleteOtp("");
              setShowDeleteModal(true);
            }}
            style={styles.logoutAllBtn}
          >
            <Text style={[styles.logoutAllBtnText, { fontFamily: bodyFont }]}>
              {t("deleteAccountBtn")}
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      <BottomTabBar active="profile" />

      {/* Share Location Explainer Sheet */}
      <Modal
        visible={showShareExplainer}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>{t("shareLocTitle")}</Text>
            <Text style={[styles.modalBody, { fontFamily: bodyFont }]}>
              {t("shareLocBody")}
            </Text>
            <Pressable
              onPress={async () => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowShareExplainer(false);
                await markShareExplainerSeen();
                await enableShareLocation();
              }}
              style={styles.ctaShadow}
            >
              <LinearGradient
                colors={gradients.button.colors}
                start={gradients.button.start}
                end={gradients.button.end}
                style={styles.modalPrimaryBtn}
              >
                <Text style={[styles.modalPrimaryText, { fontFamily: bodyFont }]}>
                  {t("shareLocAllowBtn")}
                </Text>
              </LinearGradient>
            </Pressable>
            <Pressable
              onPress={() => setShowShareExplainer(false)}
              style={styles.modalSecondaryBtn}
            >
              <Text style={[styles.modalSecondaryText, { fontFamily: bodyFont }]}>
                {t("shareLocNotNowBtn")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Permission Denied Modal */}
      <Modal
        visible={showDeniedModal}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.modalBackdropCenter}>
          <View style={styles.dialogCard}>
            <Text style={styles.modalTitle}>{t("shareLocDeniedTitle")}</Text>
            <Text style={[styles.modalBody, { fontFamily: bodyFont }]}>
              {t("shareLocDeniedBody")}
            </Text>
            <View style={styles.dialogRow}>
              <Pressable
                onPress={() => setShowDeniedModal(false)}
                style={styles.dialogCancelBtn}
              >
                <Text style={[styles.dialogCancelText, { fontFamily: bodyFont }]}>
                  {t("logoutCancel")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setShowDeniedModal(false);
                  Linking.openSettings();
                }}
                style={styles.dialogPrimaryBtn}
              >
                <Text style={[styles.dialogPrimaryText, { fontFamily: bodyFont }]}>
                  {t("shareLocOpenSettingsBtn")}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Morning / Evening Route & Stop Picker */}
      <Modal
        visible={showTripModal}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>{t("profileChooseTripTitle")}</Text>
            <Text style={[styles.modalBody, { fontFamily: bodyFont }]}>
              {t("profileChooseTripSub")}
            </Text>
            <Pressable
              onPress={() => {
                setShowTripModal(false);
                router.push({ pathname: "/route", params: { trip: "MORNING" } });
              }}
              style={styles.tripChoiceBtn}
            >
              <Text style={styles.tripChoiceText}>
                {t("profileMorningTrip")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setShowTripModal(false);
                router.push({ pathname: "/route", params: { trip: "EVENING" } });
              }}
              style={styles.tripChoiceBtn}
            >
              <Text style={styles.tripChoiceText}>
                {t("profileEveningTrip")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setShowTripModal(false)}
              style={styles.modalSecondaryBtn}
            >
              <Text style={[styles.modalSecondaryText, { fontFamily: bodyFont }]}>
                {t("logoutCancel")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* About Modal */}
      <Modal
        visible={showAboutModal}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.modalBackdropCenter}>
          <View style={styles.dialogCard}>
            <Text style={styles.modalTitle}>{t("aboutTitle")}</Text>
            <Text style={[styles.modalBody, { fontFamily: bodyFont }]}>
              {t("aboutBody")}
            </Text>
            <Text style={[styles.aboutVer, { fontFamily: bodyFont }]}>
              {t("aboutVersion")}
            </Text>
            <Pressable
              onPress={() => setShowAboutModal(false)}
              style={styles.dialogPrimaryBtnFull}
            >
              <Text style={[styles.dialogPrimaryText, { fontFamily: bodyFont }]}>
                {t("aboutOk")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Delete Account Confirmation Dialog */}
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.modalBackdropCenter}>
          <View style={styles.dialogCard}>
            <Text style={styles.modalTitle}>{t("deleteAccountTitle")}</Text>
            <Text style={[styles.modalBody, { fontFamily: bodyFont }]}>
              {t("deleteAccountBody")}
            </Text>
            <TextInput
              value={deleteOtp}
              onChangeText={setDeleteOtp}
              placeholder="6-digit OTP"
              keyboardType="number-pad"
              maxLength={6}
              style={{
                width: "100%",
                borderWidth: 1,
                borderColor: colors.borderLight,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 10,
                fontSize: 16,
                color: colors.deepNavy,
              }}
            />
            <View style={styles.dialogRow}>
              <Pressable
                onPress={() => setShowDeleteModal(false)}
                disabled={deletingAccount}
                style={styles.dialogCancelBtn}
              >
                <Text style={[styles.dialogCancelText, { fontFamily: bodyFont }]}>
                  {t("deleteAccountCancel")}
                </Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmDeleteAccount}
                disabled={deletingAccount}
                style={styles.dialogDangerBtn}
              >
                <Text style={[styles.dialogPrimaryText, { fontFamily: bodyFont }]}>
                  {deletingAccount ? "..." : t("deleteAccountConfirm")}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={accountDeletedDone}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.modalBackdropCenter}>
          <View style={styles.dialogCard}>
            <Text style={styles.modalTitle}>{t("deleteAccountDoneTitle")}</Text>
            <Text style={[styles.modalBody, { fontFamily: bodyFont }]}>
              {t("deleteAccountDoneBody")}
            </Text>
            <Pressable
              onPress={() => {
                setAccountDeletedDone(false);
                if (router.canDismiss()) router.dismissAll();
                router.replace("/college");
              }}
              style={styles.dialogPrimaryBtnFull}
            >
              <Text style={[styles.dialogPrimaryText, { fontFamily: bodyFont }]}>
                {t("aboutOk")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Log Out Confirmation Dialog */}
      <Modal
        visible={showLogoutModal}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.modalBackdropCenter}>
          <View style={styles.dialogCard}>
            <View style={styles.logoutIconCircle}>
              <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
                  stroke={colors.error}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <Text style={styles.modalTitle}>{t("logoutTitle")}</Text>
            <Text style={[styles.modalBody, { fontFamily: bodyFont }]}>
              {t("logoutBody")}
            </Text>
            <View style={styles.dialogRow}>
              <Pressable
                onPress={() => setShowLogoutModal(false)}
                style={styles.dialogCancelBtn}
              >
                <Text style={[styles.dialogCancelText, { fontFamily: bodyFont }]}>
                  {t("logoutCancel")}
                </Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmLogout}
                style={styles.dialogDangerBtn}
              >
                <Text style={[styles.dialogPrimaryText, { fontFamily: bodyFont }]}>
                  {t("logoutConfirm")}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ChevronRight() {
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
      <Path
        d="M6.75 4.5L11.25 9L6.75 13.5"
        stroke={colors.textSecondary}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.deepOrange },
  headerWrap: { overflow: "hidden", paddingBottom: spacing.lg },
  headerContent: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.md,
    alignItems: "center",
    gap: 4,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.25)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.55)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  avatarText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 28,
    color: colors.white,
  },
  studentName: {
    ...typography.studentName,
    color: colors.white,
    textAlign: "center",
  },
  metaText: {
    fontSize: 15,
    color: "rgba(255,255,255,0.92)",
    textAlign: "center",
  },
  collegeText: {
    fontSize: 15,
    color: "rgba(255,255,255,0.84)",
    textAlign: "center",
  },
  sheet: {
    flex: 1,
    backgroundColor: "#F6F5FB",
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    overflow: "hidden",
  },
  sheetContent: {
    padding: spacing.pageMargin,
    gap: 16,
    paddingBottom: spacing.xl,
  },
  errorBox: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
  },
  errorText: { fontSize: 15, color: colors.error },
  menuCard: {
    borderRadius: radii.collegeCard,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: "hidden",
    ...shadows.soft,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 15,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 17,
    color: colors.deepNavy,
  },
  rowSub: { fontSize: 15, color: colors.textSecondary },
  divider: { height: 1, backgroundColor: colors.borderLight, marginHorizontal: spacing.md },
  langPill: {
    flexDirection: "row",
    backgroundColor: colors.softGrey,
    borderRadius: radii.pill,
    padding: 3,
    gap: 2,
  },
  langOption: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  langOptionActive: {
    backgroundColor: colors.deepOrange,
  },
  langText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  langTextActive: {
    color: colors.white,
  },
  logoutBtn: {
    height: 54,
    borderRadius: radii.pill,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutAllBtn: {
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutAllBtnText: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.error,
  },
  logoutBtnText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.error,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(27, 20, 80, 0.50)",
    justifyContent: "flex-end",
  },
  modalBackdropCenter: {
    flex: 1,
    backgroundColor: "rgba(27, 20, 80, 0.55)",
    justifyContent: "center",
    padding: spacing.pageMargin,
  },
  modalSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    padding: spacing.lg,
    gap: 12,
    ...shadows.sheet,
  },
  dialogCard: {
    backgroundColor: colors.white,
    borderRadius: radii.sheet,
    padding: spacing.lg,
    alignItems: "center",
    gap: 12,
    ...shadows.sheet,
  },
  logoutIconCircle: {
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: colors.errorBg,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    ...typography.badgeTitle,
    color: colors.deepNavy,
    textAlign: "center",
  },
  modalBody: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: "center",
  },
  aboutVer: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.deepNavy,
  },
  ctaShadow: { borderRadius: radii.pill, ...shadows.orangeGlow },
  modalPrimaryBtn: {
    height: 54,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  modalPrimaryText: { fontSize: 16, fontWeight: "700", color: colors.white },
  modalSecondaryBtn: {
    height: 46,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSecondaryText: { fontSize: 16, fontWeight: "700", color: colors.textSecondary },
  dialogRow: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
    marginTop: 4,
  },
  dialogCancelBtn: {
    flex: 1,
    height: 50,
    borderRadius: radii.pill,
    backgroundColor: colors.softGrey,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogCancelText: { fontSize: 16, fontWeight: "700", color: colors.deepNavy },
  dialogPrimaryBtn: {
    flex: 1,
    height: 50,
    borderRadius: radii.pill,
    backgroundColor: colors.deepOrange,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogPrimaryBtnFull: {
    width: "100%",
    height: 50,
    borderRadius: radii.pill,
    backgroundColor: colors.deepOrange,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  dialogDangerBtn: {
    flex: 1,
    height: 50,
    borderRadius: radii.pill,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogPrimaryText: { fontSize: 16, fontWeight: "700", color: colors.white },
  tripChoiceBtn: {
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.softGrey,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  tripChoiceText: {
    fontFamily: fonts.headingBold,
    fontSize: 17,
    color: colors.deepNavy,
  },
});
