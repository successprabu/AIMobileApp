import React, { useEffect, useLayoutEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Chip, Snackbar, Switch, Text, TextInput } from "react-native-paper";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { dayKey, getProjects, listConStaff, newRef, saveProject, setSiteLocation, type ConStaff } from "../../api/construction";
import { currentSpot } from "../../construction/location";
import { CON, Card, styles } from "../../components/construction/ConUi";

type Form = {
  id: number;
  clientRef: string;
  name: string;
  code: string;
  clientName: string;
  address: string;
  city: string;
  startDate: string | null;
  endDate: string | null;
  budget: string;
  status: "Active" | "OnHold" | "Completed";
  isActive: boolean;
  attendancePhoto: boolean;
};

const STATUSES = [
  { id: "Active", label: "Active" },
  { id: "OnHold", label: "On hold" },
  { id: "Completed", label: "Completed" },
] as const;

/** Admin: add or edit a project (needs network, so every phone sees the same project list). */
export default function ConProjectFormScreen({ navigation, route }: MainStackProps<"ConProjectForm">) {
  const projectId = route.params?.projectId ?? 0;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [form, setForm] = useState<Form>({
    id: 0, clientRef: newRef(), name: "", code: "", clientName: "", address: "", city: "", startDate: dayKey(), endDate: null,
    budget: "", status: "Active", isActive: true, attendancePhoto: false,
  });
  const [hasSite, setHasSite] = useState(false);
  const [locating, setLocating] = useState(false);
  const [picking, setPicking] = useState<"startDate" | "endDate" | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  /** Site staff logins, and the ones on this project. */
  const [staff, setStaff] = useState<ConStaff[]>([]);
  const [team, setTeam] = useState<number[]>([]);
  /** Only send the team once the staff list loaded (otherwise saving would empty it). */
  const [staffLoaded, setStaffLoaded] = useState(false);
  useEffect(() => {
    void listConStaff().then((r) => {
      if (!r.ok) return;
      setStaffLoaded(true);
      const list = (r.data ?? []).filter((s) => s.isActive);
      setStaff(list);
      if (projectId) setTeam(list.filter((s) => s.projectIds.includes(projectId)).map((s) => s.id));
    });
  }, [projectId]);
  const toggle = (id: number) => setTeam((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));

  useLayoutEffect(() => navigation.setOptions({ title: tx(projectId ? "Edit project" : "New project") }), [navigation, projectId, tx]);

  useEffect(() => {
    if (!projectId) return;
    void getProjects().then((r) => {
      const p = r.data?.projects.find((x) => x.id === projectId);
      if (!p) return;
      setForm({
        id: p.id, clientRef: p.clientRef ?? newRef(), name: p.name, code: p.code ?? "", clientName: p.clientName ?? "", address: p.address ?? "",
        city: p.city ?? "", startDate: p.startDate ? p.startDate.slice(0, 10) : null, endDate: p.endDate ? p.endDate.slice(0, 10) : null,
        budget: p.budget ? String(p.budget) : "", status: p.status, isActive: p.isActive, attendancePhoto: !!p.attendancePhoto,
      });
      setHasSite(!!p.hasSiteLocation);
    });
  }, [projectId]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const onPick = (e: DateTimePickerEvent, v?: Date) => {
    const which = picking;
    if (Platform.OS === "android") setPicking(null);
    if (e.type === "set" && v && which) set(which, dayKey(v));
  };

  const save = async () => {
    if (form.name.trim().length < 2) return setMessage(tx("Enter the project name."));
    setSaving(true);
    const r = await saveProject({ ...form, budget: form.budget ? Number(form.budget) : null, staffIds: staffLoaded ? team : undefined });
    setSaving(false);
    setMessage(tx(r.message));
    if (r.ok) setTimeout(() => navigation.goBack(), 600);
  };

  /** Saves where the admin is standing as the site's location (for attendance proof). */
  const markSite = async () => {
    if (!form.id) return;
    setLocating(true);
    const spot = await currentSpot(15000);
    if (!spot) {
      setLocating(false);
      return setMessage(tx("The location could not be read. Turn on location and allow it for My Success."));
    }
    const r = await setSiteLocation(form.id, spot.lat, spot.lng);
    setLocating(false);
    setMessage(tx(r.message));
    if (r.ok) setHasSite(true);
  };

  const dateLabel = (v: string | null) => (v ? new Date(`${v}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : tx("Not set"));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Card>
          <View style={{ gap: 12 }}>
            <TextInput mode="outlined" label={tx("Project name")} value={form.name} onChangeText={(v) => set("name", v)} maxLength={150} />
            <TextInput mode="outlined" label={tx("Client / owner name (optional)")} value={form.clientName} onChangeText={(v) => set("clientName", v)} maxLength={150} />
            <TextInput mode="outlined" label={tx("Site address")} value={form.address} onChangeText={(v) => set("address", v)} maxLength={300} multiline />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TextInput mode="outlined" label={tx("City / town")} value={form.city} onChangeText={(v) => set("city", v)} maxLength={80} style={{ flex: 1 }} />
              <TextInput mode="outlined" label={tx("Code (optional)")} value={form.code} onChangeText={(v) => set("code", v)} maxLength={30} style={{ width: 130 }} />
            </View>
          </View>
        </Card>

        <Card>
          <View style={{ gap: 10 }}>
            <Button mode="outlined" icon="calendar-start" onPress={() => setPicking("startDate")}>{tx("Start")}: {dateLabel(form.startDate)}</Button>
            <Button mode="outlined" icon="calendar-check" onPress={() => setPicking("endDate")}>{tx("Planned completion")}: {dateLabel(form.endDate)}</Button>
            {picking && (
              <DateTimePicker mode="date" value={new Date(`${form[picking] ?? dayKey()}T00:00:00`)} onChange={onPick} />
            )}
            {picking && Platform.OS === "ios" && <Button onPress={() => setPicking(null)}>{tx("Done")}</Button>}
            <TextInput mode="outlined" label={tx("Budget ₹ (optional, only admins see it)")} keyboardType="numeric" value={form.budget}
              onChangeText={(v) => set("budget", v.replace(/[^0-9.]/g, ""))} />
            <Text style={{ color: c.textMuted }}>{tx("Status")}</Text>
            <View style={styles.wrap}>
              {STATUSES.map((s) => (
                <Chip key={s.id} selected={form.status === s.id} onPress={() => set("status", s.id)}>{tx(s.label)}</Chip>
              ))}
            </View>
            {form.id > 0 && (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: c.text }}>{tx(form.isActive ? "Shown in the app" : "Hidden (archived)")}</Text>
                <Switch value={form.isActive} onValueChange={(v) => set("isActive", v)} />
              </View>
            )}
          </View>
        </Card>

        <Card>
          <Text style={{ color: c.text, fontWeight: "800", marginBottom: 8 }}>📍 {tx("Attendance proof")}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <Text style={{ color: c.text, flex: 1 }}>{tx("Ask for a photo of the workers with attendance")}</Text>
            <Switch value={form.attendancePhoto} onValueChange={(v) => set("attendancePhoto", v)} />
          </View>
          {form.id > 0 ? (
            <View style={{ marginTop: 10, gap: 6 }}>
              <Text style={{ color: c.textMuted, fontSize: 13 }}>
                {hasSite
                  ? `✅ ${tx("Site location saved. Attendance shows how far from the site it was marked.")}`
                  : tx("Stand at the site and save its location. Attendance then shows how far from the site it was marked.")}
              </Text>
              <Button mode="outlined" icon="crosshairs-gps" onPress={() => void markSite()} loading={locating} disabled={locating} style={{ alignSelf: "flex-start" }}>
                {tx(hasSite ? "Update site location (I am at the site)" : "Save site location (I am at the site)")}
              </Button>
            </View>
          ) : (
            <Text style={{ color: c.textMuted, fontSize: 13, marginTop: 8 }}>{tx("After saving the project, open it again here to save the site location.")}</Text>
          )}
        </Card>

        <Card>
          <Text style={{ color: c.text, fontWeight: "800", marginBottom: 8 }}>👷 {tx("Site team")} ({team.length})</Text>
          {staff.length === 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: c.textMuted }}>{tx("No site staff yet. Add supervisors and engineers, then tick them here.")}</Text>
              <Button mode="text" icon="account-plus-outline" onPress={() => navigation.navigate("ConStaff")} style={{ alignSelf: "flex-start" }}>
                {tx("Add site staff")}
              </Button>
            </View>
          ) : (
            <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 14, overflow: "hidden" }}>
              {staff.map((s, i) => {
                const on = team.includes(s.id);
                return (
                  <Pressable key={s.id} onPress={() => toggle(s.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={s.name}
                    style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, minHeight: 52, backgroundColor: on ? `${CON.accent}14` : "transparent",
                      borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.border }}>
                    <MaterialCommunityIcons name={on ? "checkbox-marked" : "checkbox-blank-outline"} size={26} color={on ? CON.accent : c.textMuted} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.text, fontWeight: on ? "800" : "500" }}>{s.name}</Text>
                      <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx(s.role)} · {s.phone}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </Card>

        <Button mode="contained" buttonColor={CON.accent} onPress={save} loading={saving} disabled={saving} style={{ borderRadius: 12 }} contentStyle={{ height: 50 }}>
          {tx("Save project")}
        </Button>
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
