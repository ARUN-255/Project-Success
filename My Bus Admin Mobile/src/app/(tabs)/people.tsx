import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { adminApi, type Driver, type Student } from "@/api/admin";
import { ApiError } from "@/api/client";
import { ScreenShell, SegmentedTabs, StatusPill } from "@/components/ScreenShell";
import { colors, spacing } from "@/theme";

export default function PeopleScreen() {
  const [tab, setTab] = useState<"drivers" | "students">("drivers");
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [driverName, setDriverName] = useState("");
  const [driverLoginId, setDriverLoginId] = useState("");
  const [driverPassword, setDriverPassword] = useState("");

  const load = useCallback(async (isRefresh = false, q?: string) => {
    if (isRefresh) setRefreshing(true);
    setError(null);
    try {
      const [driverList, studentList] = await Promise.all([
        adminApi.listDrivers(),
        adminApi.listStudents(q),
      ]);
      setDrivers(driverList);
      setStudents(studentList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load people.");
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

  async function handleAddDriver() {
    if (!driverName.trim() || !driverLoginId.trim() || driverPassword.length < 8) {
      setError("Enter name, login ID, and an 8+ character password.");
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const created = await adminApi.createDriver({
        name: driverName.trim(),
        loginId: driverLoginId.trim(),
        password: driverPassword,
      });
      setDrivers((prev) => [created, ...prev]);
      setDriverName("");
      setDriverLoginId("");
      setDriverPassword("");
      setNotice("Driver added.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add driver.");
    }
  }

  async function handleToggleDriver(driver: Driver) {
    setError(null);
    try {
      const updated = await adminApi.setDriverActive(driver.id, !driver.active);
      setDrivers((prev) => prev.map((d) => (d.id === driver.id ? updated : d)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update driver.");
    }
  }

  async function handleSearchStudents() {
    setLoading(true);
    await load(false, search);
  }

  async function handleToggleStudent(student: Student) {
    setError(null);
    try {
      const updated = await adminApi.setStudentActive(student.id, !student.active);
      setStudents((prev) => prev.map((s) => (s.id === student.id ? updated : s)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update student.");
    }
  }

  async function handleResetStudent(studentId: number) {
    setError(null);
    setNotice(null);
    try {
      await adminApi.resetStudent(studentId);
      setNotice(`Student #${studentId} reset successfully.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reset student.");
    }
  }

  return (
    <ScreenShell
      title="People"
      subtitle={`${drivers.length} drivers · ${students.length} students`}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => void load(true, search)}
      error={error}
    >
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { key: "drivers", label: "Drivers" },
          { key: "students", label: "Students" },
        ]}
      />

      {notice ? (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      {tab === "drivers" ? (
        <>
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Add Driver</Text>
            <TextInput
              style={styles.input}
              value={driverName}
              onChangeText={setDriverName}
              placeholder="Full name"
              placeholderTextColor={colors.textSecondary}
            />
            <TextInput
              style={[styles.input, { marginTop: spacing.sm }]}
              value={driverLoginId}
              onChangeText={setDriverLoginId}
              autoCapitalize="none"
              placeholder="Login ID"
              placeholderTextColor={colors.textSecondary}
            />
            <View style={[styles.inlineRow, { marginTop: spacing.sm }]}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={driverPassword}
                onChangeText={setDriverPassword}
                secureTextEntry
                placeholder="Password (8+ chars)"
                placeholderTextColor={colors.textSecondary}
              />
              <TouchableOpacity style={styles.addBtn} onPress={() => void handleAddDriver()}>
                <Text style={styles.addBtnText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>

          {drivers.map((driver) => (
            <View key={driver.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.cardTitle}>{driver.name}</Text>
                  <Text style={styles.meta}>Login: {driver.loginId}</Text>
                </View>
                <StatusPill
                  label={driver.active ? "Active" : "Inactive"}
                  tone={driver.active ? "ok" : "bad"}
                />
              </View>
              <TouchableOpacity
                style={styles.outlineBtn}
                onPress={() => void handleToggleDriver(driver)}
              >
                <Text style={styles.outlineBtnText}>
                  {driver.active ? "Deactivate" : "Reactivate"}
                </Text>
              </TouchableOpacity>
            </View>
          ))}
        </>
      ) : (
        <>
          <View style={styles.formCard}>
            <View style={styles.inlineRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={search}
                onChangeText={setSearch}
                placeholder="Search name or reg no..."
                placeholderTextColor={colors.textSecondary}
              />
              <TouchableOpacity style={styles.addBtn} onPress={() => void handleSearchStudents()}>
                <Text style={styles.addBtnText}>Search</Text>
              </TouchableOpacity>
            </View>
          </View>

          {students.map((student) => (
            <View key={student.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.cardTitle}>{student.name}</Text>
                  <Text style={styles.meta}>
                    {student.regNo}
                    {student.email ? ` · ${student.email}` : ""}
                  </Text>
                </View>
                <StatusPill
                  label={student.active ? "Active" : "Inactive"}
                  tone={student.active ? "ok" : "bad"}
                />
              </View>
              <View style={[styles.inlineRow, { marginTop: spacing.sm }]}>
                <TouchableOpacity
                  style={[styles.outlineBtn, { flex: 1, marginTop: 0 }]}
                  onPress={() => void handleToggleStudent(student)}
                >
                  <Text style={styles.outlineBtnText}>
                    {student.active ? "Deactivate" : "Reactivate"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.outlineBtn, { flex: 1, marginTop: 0 }]}
                  onPress={() => void handleResetStudent(student.id)}
                >
                  <Text style={styles.outlineBtnText}>Reset Device</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </>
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
  inlineRow: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  input: {
    backgroundColor: colors.softGrey,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.textPrimary,
  },
  addBtn: {
    backgroundColor: colors.deepOrange,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  addBtnText: { color: colors.white, fontWeight: "800", fontSize: 13 },
  noticeBox: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: spacing.md,
  },
  noticeText: { color: "#065F46", fontSize: 13, fontWeight: "600" },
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
  meta: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  outlineBtn: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  outlineBtnText: { color: colors.deepNavy, fontSize: 13, fontWeight: "700" },
});
