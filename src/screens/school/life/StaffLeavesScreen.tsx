import React, { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, TextInput } from "react-native-paper";
import { schoolError } from "../../../api/school";
import { decideLeave, staffLeaves, type Leave, type LeaveStatus } from "../../../api/schoolLife";
import { useSchoolAuth } from "../../../context/SchoolAuthContext";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Notice, PillButton } from "../../../components/ui/AuthUi";
import { Chips, SCHOOL_GREEN, day, ui } from "../schoolUi";

const TONE: Record<LeaveStatus, string> = { Pending: "#d97706", Approved: "#16a34a", Rejected: "#dc2626", Cancelled: "#64748b" };

/** Staff: leave requests from parents. Approving marks those school days as leave in attendance. */
export default function StaffLeavesScreen() {
  const { school } = useSchoolAuth();
  const sid = school?.user.schoolId ?? "";
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [items, setItems] = useState<Leave[]>([]);
  const [tab, setTab] = useState<LeaveStatus>("Pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await staffLeaves(sid));
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not load leave requests.") });
    } finally {
      setLoading(false);
    }
  }, [sid]);
  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (l: Leave, status: "Approved" | "Rejected") => {
    setBusy(l.id);
    try {
      const r = await decideLeave(sid, l.id, status, notes[l.id] ?? "");
      setItems((x) => x.map((y) => (y.id === l.id ? r.item : y)));
      setNote({ kind: "success", text: status === "Approved" ? `✅ Approved.${r.marked ? ` ${r.marked} day(s) marked as leave.` : ""} The parent is notified.` : "Rejected. The parent is notified." });
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not save.") });
    } finally {
      setBusy("");
    }
  };

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  const shown = items.filter((l) => l.status === tab);
  const days = (l: Leave) => Math.round((Date.parse(l.to) - Date.parse(l.from)) / 86400000) + 1;

  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {note ? <Notice kind={note.kind} text={note.text} /> : null}
      <Chips<LeaveStatus> items={["Pending", "Approved", "Rejected", "Cancelled"]} value={tab} onChange={setTab} label={(s) => `${s} (${items.filter((l) => l.status === s).length})`} color={SCHOOL_GREEN} />
      <View style={{ height: 10 }} />
      {shown.map((l) => (
        <View key={l.id} style={[styles.card, { backgroundColor: c.surface, borderColor: l.status === "Pending" ? TONE.Pending : c.border }]}>
          <View style={styles.head}>
            <Text style={{ color: c.text, fontWeight: "800", flex: 1 }}>
              {l.studentName} <Text style={{ color: c.textMuted, fontWeight: "400" }}>· {l.className} {l.section}</Text>
            </Text>
            <Text style={[styles.badge, { color: TONE[l.status], backgroundColor: `${TONE[l.status]}1f` }]}>{l.status}</Text>
          </View>
          <Text style={{ color: c.text, fontWeight: "700", marginTop: 4 }}>
            🗓️ {day(l.from)}
            {l.to !== l.from ? ` – ${day(l.to)}` : ""} · {days(l)} day{days(l) > 1 ? "s" : ""}
          </Text>
          <Text style={{ color: c.text, marginTop: 4 }}>“{l.reason}”</Text>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>
            {l.parentName} · {day(l.createdAt)}
          </Text>
          {l.status === "Pending" ? (
            <>
              <TextInput mode="outlined" dense label="Note to parent (optional)" value={notes[l.id] ?? ""} onChangeText={(v) => setNotes((n) => ({ ...n, [l.id]: v }))} maxLength={300} style={{ marginTop: 8 }} activeOutlineColor={SCHOOL_GREEN} />
              <View style={styles.btns}>
                <PillButton label="Approve" icon="check" color={SCHOOL_GREEN} onPress={() => void decide(l, "Approved")} loading={busy === l.id} disabled={!!busy} style={{ flex: 1 }} />
                <PillButton label="Reject" icon="close" variant="outline" color={c.danger} onPress={() => void decide(l, "Rejected")} disabled={!!busy} style={{ flex: 1 }} />
              </View>
            </>
          ) : l.decidedBy ? (
            <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 4 }}>
              {l.status} by {l.decidedBy}
              {l.note ? ` · “${l.note}”` : ""}
            </Text>
          ) : null}
        </View>
      ))}
      {!shown.length ? <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 20 }}>{tab === "Pending" ? "🎉 No leave requests waiting." : "Nothing here."}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 12, marginBottom: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, fontWeight: "800", fontSize: 12, overflow: "hidden" },
  btns: { flexDirection: "row", gap: 8, marginTop: 8 },
});
