import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, FAB, SegmentedButtons, Snackbar, Switch, Text, TextInput } from "react-native-paper";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { dayKey, getTasks, listConStaff, newRef, type ConStaff, type ConTask, type TaskKind, type TaskStatus } from "../../api/construction";
import { pendingCon, saveCon } from "../../construction/conQueue";
import Sheet from "../../components/ui/Sheet";
import { CON, Card, Empty, OfflineNote, Pill, SyncStrip, styles } from "../../components/construction/ConUi";
import ConPhotos from "../../components/construction/ConPhotos";
import { useCheer } from "../../components/construction/Cheer";
import ConProjectNav from "../../components/construction/ConProjectNav";

type Form = {
  id: number;
  clientRef: string;
  kind: TaskKind;
  title: string;
  details: string;
  assignedTo: number | null;
  dueDate: string | null;
  priority: "Low" | "Normal" | "High";
  status: TaskStatus;
  progressPct: number;
  causesDelay: boolean;
};

const STATUS: { id: TaskStatus; label: string; color: string }[] = [
  { id: "Open", label: "Open", color: CON.amber },
  { id: "InProgress", label: "In progress", color: CON.sky },
  { id: "Done", label: "Done", color: CON.green },
];
const PRIORITY_COLOR = { Low: CON.steel, Normal: CON.sky, High: CON.red } as const;

/** Tasks to do and site issues (problems, delays). Can be added and updated offline. */
export default function ConTasksScreen({ navigation, route }: MainStackProps<"ConTasks">) {
  const { projectId } = route.params;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const isAdmin = user?.userType === "CU";
  const [kind, setKind] = useState<TaskKind>(route.params.kind ?? "Task");
  const [show, setShow] = useState<"open" | "all">("open");
  const [items, setItems] = useState<ConTask[] | null>(null);
  const [waiting, setWaiting] = useState<string[]>([]);
  const [staff, setStaff] = useState<ConStaff[]>([]);
  const [fromPhone, setFromPhone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const { cheer, cheerNode } = useCheer();

  useLayoutEffect(() => navigation.setOptions({ title: tx(kind === "Issue" ? "Issues" : "Tasks") }), [navigation, kind, tx]);

  const load = useCallback(async () => {
    const r = await getTasks(projectId, kind, show === "open" ? "open" : undefined);
    setRefreshing(false);
    setItems(r.ok ? r.data ?? [] : []);
    setFromPhone(!!r.fromPhone);
    if (!r.ok) setMessage(tx(r.message));
    setWaiting((await pendingCon()).filter((p) => p.op === "task" && p.projectId === projectId && p.data.kind === kind).map((p) => p.label));
  }, [projectId, kind, show, tx]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (isAdmin) void listConStaff().then((r) => r.ok && setStaff((r.data ?? []).filter((s) => s.isActive && s.projectIds.includes(projectId))));
  }, [isAdmin, projectId]);

  const blank = (): Form => ({
    id: 0, clientRef: newRef(), kind, title: "", details: "", assignedTo: null, dueDate: null, priority: "Normal", status: "Open", progressPct: 0, causesDelay: false,
  });
  const edit = (t: ConTask) =>
    setForm({
      id: t.id, clientRef: t.clientRef, kind: t.kind, title: t.title, details: t.details ?? "", assignedTo: t.assignedTo ?? null,
      dueDate: t.dueDate ? t.dueDate.slice(0, 10) : null, priority: t.priority, status: t.status, progressPct: t.progressPct, causesDelay: t.causesDelay,
    });

  const save = async (patch?: Partial<Form>) => {
    const f = { ...form!, ...patch };
    if (f.title.trim().length < 2) return setMessage(tx("Enter a short title."));
    setSaving(true);
    const label = `${tx(f.kind)}: ${f.title.trim()}${f.status === "Done" ? ` · ${tx("Done")}` : ""}`;
    const r = await saveCon("task", { ...f, projectId }, label, projectId);
    setSaving(false);
    if (!r.ok) return setMessage(tx(r.message));
    setForm(null);
    if (f.status === "Done") cheer("✅", tx(f.kind === "Issue" ? "Problem solved!" : "Task done!"), tx("One less thing to worry about 😌"), CON.green);
    else if (!f.id && f.kind === "Issue") cheer("🛠️", tx("Issue noted"), tx("Your admin can see it now."), CON.red);
    else if (!f.id) cheer("📝", tx("Task added"), f.dueDate ? `📅 ${tx("Due")} ${new Date(`${f.dueDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : undefined);
    else setMessage(`💾 ${tx("Saved")}`);
    void load();
  };

  const onPick = (e: DateTimePickerEvent, v?: Date) => {
    if (Platform.OS === "android") setPicking(false);
    if (e.type === "set" && v && form) setForm({ ...form, dueDate: dayKey(v) });
  };

  const today = dayKey();

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ConProjectNav projectId={projectId} current={kind} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <SyncStrip onSent={load} />
        <OfflineNote show={fromPhone} />
        <SegmentedButtons value={kind} onValueChange={(v) => setKind(v as TaskKind)} style={{ marginBottom: 8 }}
          buttons={[{ value: "Task", label: tx("Tasks"), icon: "clipboard-check-outline" }, { value: "Issue", label: tx("Issues"), icon: "alert-octagon-outline" }]} />
        <View style={[styles.wrap, { marginBottom: 12 }]}>
          <Chip selected={show === "open"} onPress={() => setShow("open")}>{tx("Open")}</Chip>
          <Chip selected={show === "all"} onPress={() => setShow("all")}>{tx("All")}</Chip>
        </View>

        {waiting.length > 0 && (
          <Card style={{ borderWidth: 1, borderColor: CON.amber }}>
            <Text style={{ color: CON.amber, fontWeight: "800", marginBottom: 4 }}>{tx("On this phone, not sent yet")}</Text>
            {waiting.map((w, i) => <Text key={i} style={{ color: c.text }}>⏳ {w}</Text>)}
          </Card>
        )}

        {items === null ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : items.length === 0 ? (
          <Card>
            <Empty icon={kind === "Issue" ? "shield-check-outline" : "clipboard-check-outline"}
              title={tx(kind === "Issue" ? "No open issues" : "No open tasks")}
              text={tx(kind === "Issue" ? "Report a problem at the site so the admin sees it at once." : "Add work for the site team with a due date.")} />
          </Card>
        ) : (
          items.map((t) => {
            const st = STATUS.find((s) => s.id === t.status) ?? STATUS[0];
            const overdue = t.status !== "Done" && !!t.dueDate && t.dueDate.slice(0, 10) < today;
            return (
              <Pressable key={t.id} onPress={() => edit(t)} accessibilityRole="button" accessibilityLabel={t.title}
                style={[styles.card, { backgroundColor: c.card, borderLeftWidth: 4, borderLeftColor: t.causesDelay ? CON.red : PRIORITY_COLOR[t.priority] }]}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: "800", textDecorationLine: t.status === "Done" ? "line-through" : "none" }}>{t.title}</Text>
                    {!!t.details && <Text style={{ color: c.textMuted, fontSize: 13 }} numberOfLines={2}>{t.details}</Text>}
                  </View>
                  <Pill text={tx(st.label)} color={st.color} />
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8 }}>
                  {!!t.dueDate && (
                    <Text style={{ color: overdue ? CON.red : c.textMuted, fontSize: 12, fontWeight: overdue ? "800" : "400" }}>
                      📅 {new Date(t.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}{overdue ? ` · ${tx("Overdue")}` : ""}
                    </Text>
                  )}
                  {!!t.assignedName && <Text style={{ color: c.textMuted, fontSize: 12 }}>👷 {t.assignedName}</Text>}
                  {t.causesDelay && <Text style={{ color: CON.red, fontSize: 12, fontWeight: "800" }}>⏱ {tx("Causing delay")}</Text>}
                  {t.kind === "Task" && t.status === "InProgress" && <Text style={{ color: CON.sky, fontSize: 12 }}>{t.progressPct}%</Text>}
                </View>
                {t.status !== "Done" && (
                  <Button compact mode="text" icon="check" textColor={CON.green} style={{ alignSelf: "flex-end" }}
                    onPress={() => {
                      setForm(null);
                      void saveCon("task", { ...t, projectId, status: "Done" }, `${tx(t.kind)}: ${t.title} · ${tx("Done")}`, projectId).then((r) => {
                        if (!r.ok) return setMessage(tx(r.message));
                        cheer(t.kind === "Issue" ? "🎯" : "✅", tx(t.kind === "Issue" ? "Problem solved!" : "Task done!"), t.title, CON.green);
                        void load();
                      });
                    }}>
                    {tx(t.kind === "Issue" ? "Mark resolved" : "Mark done")}
                  </Button>
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <FAB icon="plus" label={tx(kind === "Issue" ? "Report issue" : "Add task")} color="#fff"
        style={{ position: "absolute", right: 16, bottom: 24, backgroundColor: kind === "Issue" ? CON.red : CON.accent }} onPress={() => setForm(blank())} />

      <Sheet visible={!!form} title={tx(form?.id ? "Edit" : kind === "Issue" ? "Report issue" : "Add task")} onClose={() => !saving && setForm(null)}>
        {form && (
          <View style={{ gap: 12 }}>
            <TextInput mode="outlined" label={tx(form.kind === "Issue" ? "What is the problem?" : "What needs doing?")} value={form.title}
              onChangeText={(v) => setForm({ ...form, title: v })} maxLength={200} autoFocus={!form.id} />
            <TextInput mode="outlined" label={tx("Details (optional)")} value={form.details} onChangeText={(v) => setForm({ ...form, details: v })} maxLength={1000} multiline />
            <View style={styles.wrap}>
              {(["Low", "Normal", "High"] as const).map((p) => (
                <Chip key={p} selected={form.priority === p} onPress={() => setForm({ ...form, priority: p })}>{tx(p)}</Chip>
              ))}
            </View>
            <Button mode="outlined" icon="calendar" onPress={() => setPicking(true)}>
              {tx("Due")}: {form.dueDate ? new Date(`${form.dueDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : tx("Not set")}
            </Button>
            {picking && <DateTimePicker mode="date" value={form.dueDate ? new Date(`${form.dueDate}T00:00:00`) : new Date()} onChange={onPick} />}
            {picking && Platform.OS === "ios" && <Button onPress={() => setPicking(false)}>{tx("Done")}</Button>}

            {isAdmin && staff.length > 0 && (
              <>
                <Text style={{ color: c.textMuted }}>{tx("Assign to")}</Text>
                <View style={styles.wrap}>
                  {staff.map((s) => (
                    <Chip key={s.id} icon="account-hard-hat" selected={form.assignedTo === s.id}
                      onPress={() => setForm({ ...form, assignedTo: form.assignedTo === s.id ? null : s.id })}>{s.name}</Chip>
                  ))}
                </View>
              </>
            )}

            {form.kind === "Issue" && (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                  <MaterialCommunityIcons name="timer-alert-outline" size={20} color={CON.red} />
                  <Text style={{ color: c.text }}>{tx("This is holding up the work")}</Text>
                </View>
                <Switch value={form.causesDelay} onValueChange={(v) => setForm({ ...form, causesDelay: v })} />
              </View>
            )}

            {form.id > 0 && (
              <>
                <Text style={{ color: c.textMuted }}>📸 {tx("Photos")}</Text>
                <ConPhotos projectId={projectId} date={dayKey()} entity="Task" entityId={form.id} title={form.kind === "Issue" ? "Issue photo" : "Task photo"} onMessage={setMessage} />
                <Text style={{ color: c.textMuted }}>{tx("Status")}</Text>
                <View style={styles.wrap}>
                  {STATUS.map((s) => <Chip key={s.id} selected={form.status === s.id} onPress={() => setForm({ ...form, status: s.id })}>{tx(s.label)}</Chip>)}
                </View>
              </>
            )}
            <Button mode="contained" buttonColor={form.kind === "Issue" ? CON.red : CON.accent} onPress={() => save()} loading={saving} disabled={saving}
              contentStyle={{ height: 48 }} style={{ borderRadius: 12 }}>
              {tx("Save")}
            </Button>
          </View>
        )}
      </Sheet>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
      {cheerNode}
    </View>
  );
}
