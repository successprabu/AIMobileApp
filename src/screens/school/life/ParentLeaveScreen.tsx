import React, { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, TextInput } from "react-native-paper";
import { schoolError } from "../../../api/school";
import { askLeave, cancelLeave, parentLeaves, type Leave, type LeaveStatus } from "../../../api/schoolLife";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Notice, PillButton } from "../../../components/ui/AuthUi";
import { Chips, SCHOOL_GREEN, Section, day, shiftDay, todayIso, ui } from "../schoolUi";
import { useMyChildren } from "./lifeUi";

const TONE: Record<LeaveStatus, string> = { Pending: "#d97706", Approved: "#16a34a", Rejected: "#dc2626", Cancelled: "#64748b" };

/** Parent: ask the class teacher for leave and see the answer. */
export default function ParentLeaveScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { child, picker, loading } = useMyChildren();
  const [items, setItems] = useState<Leave[]>([]);
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(todayIso());
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await parentLeaves());
    } catch {
      /* list is optional */
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    if (!child) return;
    setBusy(true);
    setNote(null);
    try {
      const l = await askLeave({ schoolId: child.school.id, studentId: child.student.id, from, to: to < from ? from : to, reason: reason.trim() });
      setItems((x) => [l, ...x]);
      setReason("");
      setNote({ kind: "success", text: "📨 Sent to the school. You will get a notification when they answer." });
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not send.") });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  const mine = items.filter((l) => l.studentId === child?.student.id);
  const t = todayIso();
  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {picker}
      {note ? <Notice kind={note.kind} text={note.text} /> : null}
      <Section icon="calendar-remove" title={`🗓️ Leave for ${child?.student.name.split(" ")[0] ?? ""}`}>
        <Text style={{ color: c.textMuted, fontSize: 12 }}>Quick pick</Text>
        <Chips
          items={["today", "tomorrow", "2days"]}
          value={from === t && to === t ? "today" : from === shiftDay(t, 1) && to === from ? "tomorrow" : from === t && to === shiftDay(t, 1) ? "2days" : ""}
          onChange={(v) => {
            if (v === "today") (setFrom(t), setTo(t));
            if (v === "tomorrow") (setFrom(shiftDay(t, 1)), setTo(shiftDay(t, 1)));
            if (v === "2days") (setFrom(t), setTo(shiftDay(t, 1)));
          }}
          label={(v) => (v === "today" ? "Today" : v === "tomorrow" ? "Tomorrow" : "Today + tomorrow")}
          color={SCHOOL_GREEN}
        />
        <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
          <TextInput mode="outlined" dense label="From (YYYY-MM-DD)" value={from} onChangeText={setFrom} style={{ flex: 1 }} activeOutlineColor={SCHOOL_GREEN} />
          <TextInput mode="outlined" dense label="To" value={to} onChangeText={setTo} style={{ flex: 1 }} activeOutlineColor={SCHOOL_GREEN} />
        </View>
        <TextInput mode="outlined" label="Reason" value={reason} onChangeText={setReason} multiline maxLength={500} placeholder="Fever / family function / travel" style={{ marginTop: 8 }} activeOutlineColor={SCHOOL_GREEN} />
        <PillButton label="Send to class teacher" icon="send" color={SCHOOL_GREEN} onPress={() => void send()} loading={busy} disabled={busy || reason.trim().length < 3} style={{ marginTop: 10 }} />
      </Section>

      <Text style={[ui.label, { color: c.text }]}>Requests</Text>
      {mine.map((l) => (
        <View key={l.id} style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ color: c.text, fontWeight: "700", flex: 1 }}>
              {day(l.from)}
              {l.to !== l.from ? ` – ${day(l.to)}` : ""}
            </Text>
            <Text style={[styles.badge, { color: TONE[l.status], backgroundColor: `${TONE[l.status]}1f` }]}>{l.status}</Text>
          </View>
          <Text style={{ color: c.text }}>{l.reason}</Text>
          {l.note ? <Text style={{ color: c.textMuted, fontSize: 12 }}>“{l.note}” — {l.decidedBy}</Text> : null}
          {l.status === "Pending" ? (
            <Text
              style={{ color: c.danger, fontWeight: "700", marginTop: 4 }}
              onPress={() =>
                Alert.alert("Cancel this request?", undefined, [
                  { text: "No", style: "cancel" },
                  { text: "Cancel request", style: "destructive", onPress: () => void cancelLeave(l.schoolId ?? child?.school.id ?? "", l.id).then(() => setItems((x) => x.map((y) => (y.id === l.id ? { ...y, status: "Cancelled" } : y)))) },
                ])
              }
            >
              Cancel request
            </Text>
          ) : null}
        </View>
      ))}
      {!mine.length ? <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 10 }}>No leave requests yet.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8, gap: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, fontWeight: "800", fontSize: 12, overflow: "hidden" },
});
