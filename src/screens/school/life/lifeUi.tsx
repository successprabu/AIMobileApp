/** Shared pieces for leave, timetable, calendar and messages screens (staff and parents). */
import React, { useEffect, useRef, useState } from "react";
import { Dimensions, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, TextInput } from "react-native-paper";
import { parentChildren, type ParentChild } from "../../../api/school";
import type { Message, Period, TimetableGrid } from "../../../api/schoolLife";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Chips, SCHOOL_GREEN } from "../schoolUi";

/** The parent's children, and which one is chosen (chips only when there is more than one). */
export function useMyChildren() {
  const [children, setChildren] = useState<ParentChild[]>([]);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    void parentChildren()
      .then(setChildren)
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);
  const child = children[idx] ?? null;
  const picker =
    children.length > 1 ? (
      <Chips items={children.map((_, i) => String(i))} value={String(idx)} onChange={(v) => setIdx(Number(v))} label={(v) => children[Number(v)]?.student.name.split(" ")[0] ?? v} color={SCHOOL_GREEN} />
    ) : null;
  return { children, child, picker, loading };
}

const DAY_NAME = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const todayName = () => DAY_NAME[new Date().getDay()];

/** Days × periods table; today's row highlighted. onCell makes cells editable. */
export function TimetableTable({ periods, days, grid, onCell }: { periods: Period[]; days: string[]; grid: TimetableGrid | null; onCell?: (day: string, i: number) => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const today = todayName();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <View style={[tt.table, { borderColor: c.border }]}>
        <View style={[tt.row, { backgroundColor: c.chipBg }]}>
          <Text style={[tt.day, { color: c.text, fontWeight: "800" }]}> </Text>
          {periods.map((p, i) => (
            <View key={i} style={[tt.cell, p.break && tt.brk]}>
              <Text style={{ color: c.text, fontWeight: "800" }}>{p.name}</Text>
              <Text style={{ color: c.textMuted, fontSize: 10 }}>
                {p.start}–{p.end}
              </Text>
            </View>
          ))}
        </View>
        {days.map((d) => (
          <View key={d} style={[tt.row, { borderTopColor: c.border, backgroundColor: d === today ? `${SCHOOL_GREEN}14` : "transparent" }]}>
            <Text style={[tt.day, { color: d === today ? SCHOOL_GREEN : c.text, fontWeight: "800" }]}>{d}</Text>
            {periods.map((p, i) => {
              const cell = grid?.[d]?.[i] ?? null;
              return p.break ? (
                <View key={i} style={[tt.cell, tt.brk]}>
                  <Text style={{ color: c.textMuted, fontSize: 11 }}>—</Text>
                </View>
              ) : (
                <Pressable key={i} disabled={!onCell} onPress={() => onCell?.(d, i)} style={[tt.cell, onCell && !cell && { backgroundColor: `${SCHOOL_GREEN}0d` }]}>
                  <Text style={{ color: c.text, fontWeight: "700", fontSize: 12 }} numberOfLines={1}>
                    {cell?.subject ?? (onCell ? "+" : "")}
                  </Text>
                  <Text style={{ color: c.textMuted, fontSize: 10 }} numberOfLines={1}>
                    {cell?.teacher ?? ""}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const tt = StyleSheet.create({
  table: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  row: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  day: { width: 46, padding: 6, alignSelf: "center" },
  cell: { width: 92, padding: 6, minHeight: 44, justifyContent: "center" },
  brk: { width: 40, backgroundColor: "rgba(148,163,184,0.12)", alignItems: "center" },
});

/** Chat bubbles + a box to write. `mine` is who "I" am (parent or staff). */
export function ChatView({ messages, mine, onSend, note, quick, busyText }: { messages: Message[]; mine: "parent" | "staff"; onSend: (text: string) => Promise<void>; note?: string; quick?: string[]; busyText?: string }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scroller = useRef<ScrollView>(null);
  useEffect(() => {
    setTimeout(() => scroller.current?.scrollToEnd({ animated: false }), 80);
  }, [messages.length]);

  // Keep the message box above the keyboard. The app draws edge to edge, so Android does not
  // shrink the screen for the keyboard: measure where this view ends and where the keyboard starts.
  const box = useRef<View>(null);
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => {
      const top = e.endCoordinates.screenY || Dimensions.get("screen").height - e.endCoordinates.height;
      box.current?.measureInWindow((_x, y, _w, h) => {
        setLift(Math.max(0, Math.round(y + h - top)));
        setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 60);
      });
    });
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setLift(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const send = async (q?: string) => {
    const t = (q ?? text).trim();
    if (t.length < 2 || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSend(t);
      setText("");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Could not send. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <View ref={box} style={{ flex: 1, paddingBottom: lift }} collapsable={false}>
      <ScrollView ref={scroller} contentContainerStyle={{ padding: 14, gap: 8 }} keyboardShouldPersistTaps="handled">
        {note ? <Text style={{ color: c.textMuted, fontSize: 12, textAlign: "center", marginBottom: 6 }}>{note}</Text> : null}
        {messages.length === 0 ? <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 20 }}>💬 No messages yet.</Text> : null}
        {messages.map((m) => {
          const me = m.from === mine;
          return (
            <View key={m.id} style={[chat.bubble, me ? chat.me : { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 }]}>
              <Text style={{ color: me ? "#fff" : c.text, lineHeight: 20 }}>{m.text}</Text>
              <Text style={{ color: me ? "#ffffffbb" : c.textMuted, fontSize: 10, marginTop: 4 }}>
                {me ? "You" : m.byName} · {new Date(m.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
              </Text>
            </View>
          );
        })}
      </ScrollView>
      {busy && busyText ? <Text style={{ color: c.textMuted, paddingHorizontal: 14, paddingBottom: 6 }}>{busyText}</Text> : null}
      {error ? <Text style={{ color: c.danger, paddingHorizontal: 14 }}>{error}</Text> : null}
      {quick?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 10, paddingVertical: 6 }} style={{ flexGrow: 0 }}>
          {quick.map((q) => (
            <Pressable key={q} disabled={busy} onPress={() => void send(q)} style={[chat.quick, { borderColor: c.border, backgroundColor: c.surface }]}>
              <Text style={{ color: c.text, fontSize: 13 }}>{q}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={[chat.bar, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <TextInput mode="outlined" dense multiline value={text} onChangeText={setText} placeholder="Write a message" maxLength={1000} style={{ flex: 1, maxHeight: 110 }} activeOutlineColor={SCHOOL_GREEN} />
        <Pressable onPress={() => void send()} disabled={busy || text.trim().length < 2} style={[chat.send, { opacity: busy || text.trim().length < 2 ? 0.5 : 1 }]} accessibilityRole="button" accessibilityLabel="Send">
          {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: "#fff", fontSize: 18 }}>➤</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const chat = StyleSheet.create({
  bubble: { maxWidth: "82%", padding: 10, borderRadius: 16, alignSelf: "flex-start" },
  me: { alignSelf: "flex-end", backgroundColor: SCHOOL_GREEN },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderTopWidth: 1 },
  quick: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: SCHOOL_GREEN, alignItems: "center", justifyContent: "center" },
});
