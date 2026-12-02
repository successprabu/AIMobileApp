import React, { useEffect, useLayoutEffect, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import { Button, Chip, Snackbar, Switch, Text, TextInput } from "react-native-paper";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { dayKey, getProjects, newRef, saveProject } from "../../api/construction";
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
    budget: "", status: "Active", isActive: true,
  });
  const [picking, setPicking] = useState<"startDate" | "endDate" | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: tx(projectId ? "Edit project" : "New project") }), [navigation, projectId, tx]);

  useEffect(() => {
    if (!projectId) return;
    void getProjects().then((r) => {
      const p = r.data?.projects.find((x) => x.id === projectId);
      if (!p) return;
      setForm({
        id: p.id, clientRef: p.clientRef ?? newRef(), name: p.name, code: p.code ?? "", clientName: p.clientName ?? "", address: p.address ?? "",
        city: p.city ?? "", startDate: p.startDate ? p.startDate.slice(0, 10) : null, endDate: p.endDate ? p.endDate.slice(0, 10) : null,
        budget: p.budget ? String(p.budget) : "", status: p.status, isActive: p.isActive,
      });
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
    const r = await saveProject({ ...form, budget: form.budget ? Number(form.budget) : null });
    setSaving(false);
    setMessage(tx(r.message));
    if (r.ok) setTimeout(() => navigation.goBack(), 600);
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

        <Button mode="contained" buttonColor={CON.accent} onPress={save} loading={saving} disabled={saving} style={{ borderRadius: 12 }} contentStyle={{ height: 50 }}>
          {tx("Save project")}
        </Button>
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
