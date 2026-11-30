import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, FAB, IconButton, Text, TextInput } from "react-native-paper";
import { schoolError } from "../../../api/school";
import { getSettings } from "../../../api/schoolErp";
import { CALENDAR_TYPES, addEvent, deleteEvent, parentCalendar, staffCalendar, updateEvent, type CalendarEvent, type CalendarType } from "../../../api/schoolLife";
import { useSchoolAuth } from "../../../context/SchoolAuthContext";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Notice, PillButton } from "../../../components/ui/AuthUi";
import Sheet from "../../../components/ui/Sheet";
import { Chips, SCHOOL_GREEN, todayIso, ui } from "../schoolUi";

type Draft = { id?: string; date: string; endDate: string; title: string; type: CalendarType; classes: string[]; note: string };
const blank = (): Draft => ({ date: todayIso(), endDate: "", title: "", type: "holiday", classes: [], note: "" });
const meta = (t: CalendarType) => CALENDAR_TYPES.find((x) => x.id === t) ?? CALENDAR_TYPES[1];

/** School calendar by month. Parents see their children's events; staff with circulars access add and change them. */
export default function CalendarScreen() {
  const { school } = useSchoolAuth();
  const isParent = school?.user.role === "parent";
  const sid = school?.user.schoolId ?? "";
  const canEdit = !isParent && (school?.user.role === "superadmin" || !!school?.permissions.includes("circulars"));
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [items, setItems] = useState<CalendarEvent[]>([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(isParent ? await parentCalendar() : await staffCalendar(sid));
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not load the calendar.") });
    } finally {
      setLoading(false);
    }
  }, [isParent, sid]);
  useEffect(() => {
    void load();
    if (canEdit) void getSettings(sid).then((r) => setClasses(r.settings.classes)).catch(() => undefined);
  }, [load, canEdit, sid]);

  const shown = useMemo(() => items.filter((e) => e.date.startsWith(month) || (e.endDate && e.date < `${month}-32` && e.endDate >= `${month}-01`)).sort((a, b) => a.date.localeCompare(b.date)), [items, month]);
  const go = (by: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + by, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const upcoming = items.filter((e) => (e.endDate || e.date) >= todayIso()).slice(0, 3);

  const save = async () => {
    if (!draft) return;
    const { id, ...body } = draft;
    setBusy(true);
    try {
      if (id) await updateEvent(sid, id, body);
      else await addEvent(sid, body);
      setNote({ kind: "success", text: id ? "Saved." : body.type === "closed" ? "🏫 Added. Parents are notified now." : "📅 Added to the calendar." });
      setMonth(body.date.slice(0, 7));
      setDraft(null);
      void load();
    } catch (e) {
      Alert.alert("Could not save", schoolError(e, "Please check and try again."));
    } finally {
      setBusy(false);
    }
  };
  const remove = (e: CalendarEvent) =>
    Alert.alert("Delete this?", e.title, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void deleteEvent(sid, e.id).then(() => setItems((l) => l.filter((x) => x.id !== e.id))).catch((er) => setNote({ kind: "error", text: schoolError(er, "Could not delete.") })) },
    ]);

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={[ui.wrap, { paddingBottom: 96 }]} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        {note ? <Notice kind={note.kind} text={note.text} /> : null}
        {upcoming.length ? (
          <View style={[styles.next, { backgroundColor: `${SCHOOL_GREEN}14` }]}>
            <Text style={{ color: SCHOOL_GREEN, fontWeight: "800", marginBottom: 4 }}>Coming up</Text>
            {upcoming.map((e) => (
              <Text key={e.id} style={{ color: c.text }}>
                {meta(e.type).emoji} {new Date(`${e.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {e.title}
              </Text>
            ))}
          </View>
        ) : null}
        <View style={styles.month}>
          <IconButton icon="chevron-left" onPress={() => go(-1)} accessibilityLabel="Previous month" />
          <Text style={{ color: c.text, fontWeight: "800", fontSize: 16, flex: 1, textAlign: "center" }}>{new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</Text>
          <IconButton icon="chevron-right" onPress={() => go(1)} accessibilityLabel="Next month" />
        </View>
        {shown.map((e) => {
          const m = meta(e.type);
          const d = new Date(`${e.date}T00:00:00`);
          return (
            <View key={`${e.schoolId ?? ""}${e.id}`} style={[styles.ev, { backgroundColor: c.surface, borderColor: c.border, borderLeftColor: m.color }]}>
              <View style={styles.when}>
                <Text style={{ color: c.text, fontWeight: "800", fontSize: 20 }}>{d.getDate()}</Text>
                <Text style={{ color: c.textMuted, fontSize: 11 }}>{d.toLocaleDateString("en-IN", { weekday: "short" })}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: "700" }}>
                  {m.emoji} {e.title}
                </Text>
                <Text style={{ color: c.textMuted, fontSize: 12 }}>
                  {m.label}
                  {e.endDate ? ` · till ${new Date(`${e.endDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}
                  {e.classes?.length ? ` · ${e.classes.join(", ")}` : ""}
                  {isParent && e.children?.length ? ` · ${e.children.join(", ")}` : ""}
                </Text>
                {e.note ? <Text style={{ color: c.text, fontSize: 12 }}>{e.note}</Text> : null}
              </View>
              {canEdit ? (
                <>
                  <IconButton icon="pencil" size={18} onPress={() => setDraft({ id: e.id, date: e.date, endDate: e.endDate, title: e.title, type: e.type, classes: [...e.classes], note: e.note })} />
                  <IconButton icon="delete-outline" size={18} onPress={() => remove(e)} />
                </>
              ) : null}
            </View>
          );
        })}
        {!shown.length ? <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 20 }}>📅 Nothing this month.</Text> : null}
      </ScrollView>
      {canEdit ? <FAB icon="calendar-plus" label="Add" color="#fff" style={styles.fab} onPress={() => setDraft(blank())} /> : null}

      <Sheet visible={!!draft} title={draft?.id ? "Edit" : "Add to calendar"} onClose={() => setDraft(null)}>
        {draft ? (
          <>
            <Chips<CalendarType> items={CALENDAR_TYPES.map((t) => t.id)} value={draft.type} onChange={(t) => setDraft({ ...draft, type: t })} label={(t) => `${meta(t).emoji} ${meta(t).label}`} color={SCHOOL_GREEN} />
            <TextInput mode="outlined" label="Title *" value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} maxLength={120} style={{ marginTop: 10 }} activeOutlineColor={SCHOOL_GREEN} />
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <TextInput mode="outlined" label="Date (YYYY-MM-DD)" value={draft.date} onChangeText={(v) => setDraft({ ...draft, date: v })} style={{ flex: 1 }} activeOutlineColor={SCHOOL_GREEN} />
              <TextInput mode="outlined" label="Till (optional)" value={draft.endDate} onChangeText={(v) => setDraft({ ...draft, endDate: v })} style={{ flex: 1 }} activeOutlineColor={SCHOOL_GREEN} />
            </View>
            <TextInput mode="outlined" label="Note (optional)" value={draft.note} onChangeText={(v) => setDraft({ ...draft, note: v })} maxLength={500} style={{ marginTop: 8 }} activeOutlineColor={SCHOOL_GREEN} />
            <Text style={[ui.label, { color: c.text }]}>For classes (none = whole school)</Text>
            <View style={styles.wrapRow}>
              {classes.map((k) => {
                const on = draft.classes.includes(k);
                return (
                  <Pressable key={k} onPress={() => setDraft({ ...draft, classes: on ? draft.classes.filter((x) => x !== k) : [...draft.classes, k] })} style={[ui.chip, { borderColor: on ? SCHOOL_GREEN : c.border, backgroundColor: on ? SCHOOL_GREEN : c.surface }]}>
                    <Text style={{ color: on ? "#fff" : c.text }}>{k}</Text>
                  </Pressable>
                );
              })}
            </View>
            {draft.type === "closed" ? <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 8 }}>Parents get a notification at once.</Text> : null}
            <PillButton label={draft.id ? "Save" : "Add"} icon="content-save-outline" color={SCHOOL_GREEN} onPress={() => void save()} loading={busy} disabled={busy || draft.title.trim().length < 2} style={{ marginTop: 14 }} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  next: { borderRadius: 14, padding: 12, marginBottom: 6, gap: 2 },
  month: { flexDirection: "row", alignItems: "center" },
  ev: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderLeftWidth: 5, borderRadius: 14, padding: 10, marginBottom: 8 },
  when: { alignItems: "center", width: 40 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  fab: { position: "absolute", right: 16, bottom: 16, backgroundColor: SCHOOL_GREEN },
});
