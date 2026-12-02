import React, { useCallback, useEffect, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Button, IconButton, Text } from "react-native-paper";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import Sheet from "../ui/Sheet";
import { discardCon, flushCon, watchConQueue, type PendingCon } from "../../construction/conQueue";
import { dayKey } from "../../api/construction";

/** Construction accent colours (SiteFlow): safety orange on the app's own theme. */
export const CON = { accent: "#ea580c", steel: "#475569", sky: "#0ea5e9", green: "#16a34a", red: "#dc2626", amber: "#d97706" };

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { theme } = useAppTheme();
  return <View style={[styles.card, { backgroundColor: theme.colors.card }, style]}>{children}</View>;
}

export function SectionTitle({ icon, text, color }: { icon: Icon; text: string; color?: string }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
      <MaterialCommunityIcons name={icon} size={20} color={color ?? CON.accent} />
      <Text style={{ color: c.text, fontWeight: "800", fontSize: 16 }}>{text}</Text>
    </View>
  );
}

/** A number with a label, for dashboards. */
export function Stat({ icon, value, label, color = CON.accent, onPress }: { icon: Icon; value: string | number; label: string; color?: string; onPress?: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={`${label}: ${value}`}
      style={[styles.stat, { backgroundColor: c.card, borderColor: `${color}55` }]}>
      <MaterialCommunityIcons name={icon} size={22} color={color} />
      <Text style={{ color: c.text, fontSize: 20, fontWeight: "900", marginTop: 4 }}>{value}</Text>
      <Text style={{ color: c.textMuted, fontSize: 12, textAlign: "center" }} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

/** A big square button for the day's jobs (attendance, report, materials...). */
export function ActionTile({ icon, label, hint, color, onPress }: { icon: Icon; label: string; hint?: string; color: string; onPress: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [styles.tile, { backgroundColor: c.card, opacity: pressed ? 0.75 : 1 }]}>
      <View style={[styles.tileIcon, { backgroundColor: `${color}1f` }]}>
        <MaterialCommunityIcons name={icon} size={28} color={color} />
      </View>
      <Text style={{ color: c.text, fontWeight: "800", marginTop: 8, textAlign: "center" }}>{label}</Text>
      {!!hint && <Text style={{ color: c.textMuted, fontSize: 12, textAlign: "center" }} numberOfLines={2}>{hint}</Text>}
    </Pressable>
  );
}

export function Pill({ text, color }: { text: string; color: string }) {
  return (
    <View style={[styles.pill, { borderColor: color, backgroundColor: `${color}1a` }]}>
      <Text style={{ color, fontSize: 12, fontWeight: "800" }}>{text}</Text>
    </View>
  );
}

export const reportColor = (s?: string | null) => (s === "Approved" ? CON.green : s === "Submitted" ? CON.sky : s === "Draft" ? CON.amber : CON.red);

export const fmtDay = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

/** ◀ Today ▶ with a calendar; never after today. */
export function DayBar({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [picking, setPicking] = useState(false);
  const d = new Date(`${date}T00:00:00`);
  const today = dayKey();
  const move = (n: number) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    const k = dayKey(x);
    if (k <= today) onChange(k);
  };
  const onPick = (e: DateTimePickerEvent, v?: Date) => {
    if (Platform.OS === "android") setPicking(false);
    if (e.type === "set" && v) onChange(dayKey(v));
  };
  return (
    <View style={[styles.dayBar, { backgroundColor: c.card }]}>
      <IconButton icon="chevron-left" onPress={() => move(-1)} accessibilityLabel={tx("Previous day")} />
      <Pressable onPress={() => setPicking(true)} style={{ flex: 1, alignItems: "center" }} accessibilityRole="button" accessibilityLabel={tx("Choose date")}>
        <Text style={{ color: c.text, fontWeight: "800", fontSize: 16 }}>{date === today ? tx("Today") : fmtDay(d)}</Text>
        {date === today && <Text style={{ color: c.textMuted, fontSize: 12 }}>{fmtDay(d)}</Text>}
      </Pressable>
      <IconButton icon="chevron-right" disabled={date >= today} onPress={() => move(1)} accessibilityLabel={tx("Next day")} />
      {picking && <DateTimePicker value={d} mode="date" maximumDate={new Date()} onChange={onPick} />}
      {picking && Platform.OS === "ios" && <Button onPress={() => setPicking(false)}>{tx("Done")}</Button>}
    </View>
  );
}

/**
 * "3 entries waiting to send" with Send now, and the list (with reasons for refused ones and Discard).
 * While it is on screen it also sends the queue when the app opens and every 30 seconds.
 * onSent runs after entries reached the server, so the screen can reload.
 */
export function SyncStrip({ onSent }: { onSent?: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [items, setItems] = useState<PendingCon[]>([]);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => watchConQueue(setItems), []);

  const send = useCallback(async (manual: boolean) => {
    if (manual) setSending(true);
    const r = await flushCon().catch(() => null);
    if (manual) {
      setSending(false);
      setNote(r === null ? tx("No network. Entries stay on this phone.") : "");
    }
    if (r && [...r.values()].some((o) => o.result)) onSent?.();
  }, [onSent, tx]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && void send(false));
    const timer = setInterval(() => void send(false), 30000);
    void send(false);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [send]);

  if (items.length === 0) return null;
  const refused = items.filter((i) => i.error).length;
  const color = refused ? CON.red : CON.amber;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={[styles.strip, { borderColor: color, backgroundColor: `${color}14` }]}>
        <MaterialCommunityIcons name={refused ? "alert-circle-outline" : "cloud-upload-outline"} size={22} color={color} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontWeight: "800" }}>
            {tx("{{n}} entries waiting to send", { n: items.length })}
          </Text>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>
            {refused ? tx("{{n}} not accepted. Tap to see why.", { n: refused }) : note || tx("Saved on this phone. They go when there is network.")}
          </Text>
        </View>
        <Button compact mode="contained" buttonColor={color} loading={sending} disabled={sending} onPress={() => void send(true)}>{tx("Send now")}</Button>
      </Pressable>
      <Sheet visible={open} title={tx("Waiting to send")} onClose={() => setOpen(false)}>
        {items.map((i) => (
          <View key={i.id} style={[styles.pendingRow, { borderColor: c.border }]}>
            <MaterialCommunityIcons name={i.error ? "alert-circle-outline" : "clock-outline"} size={20} color={i.error ? CON.red : c.textMuted} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: "700" }}>{i.label}</Text>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>{new Date(i.savedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</Text>
              {!!i.error && <Text style={{ color: CON.red, fontSize: 13 }}>{tx(i.error)}</Text>}
            </View>
            {!!i.error && <Button compact textColor={CON.red} onPress={() => void discardCon(i.id)}>{tx("Discard")}</Button>}
          </View>
        ))}
        <Button mode="contained" style={{ marginTop: 12, borderRadius: 12 }} loading={sending} disabled={sending} onPress={() => void send(true)}>{tx("Send now")}</Button>
      </Sheet>
    </>
  );
}

/** Shown when a screen is showing the phone's copy because there is no network. */
export function OfflineNote({ show }: { show?: boolean }) {
  const { theme } = useAppTheme();
  const tx = useTx();
  if (!show) return null;
  return (
    <View style={[styles.offline, { backgroundColor: `${CON.steel}18` }]}>
      <MaterialCommunityIcons name="wifi-off" size={16} color={CON.steel} />
      <Text style={{ color: theme.colors.text, fontSize: 13, flex: 1 }}>{tx("No network: showing what was last loaded on this phone.")}</Text>
    </View>
  );
}

export function Empty({ icon, title, text }: { icon: Icon; title: string; text?: string }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <View style={{ alignItems: "center", padding: 16 }}>
      <MaterialCommunityIcons name={icon} size={44} color={c.textMuted} />
      <Text style={{ color: c.text, fontWeight: "800", marginTop: 6, textAlign: "center" }}>{title}</Text>
      {!!text && <Text style={{ color: c.textMuted, textAlign: "center" }}>{text}</Text>}
    </View>
  );
}

export const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 16, marginBottom: 14, elevation: 1, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  stat: { flex: 1, minWidth: 96, borderRadius: 14, borderWidth: 1, padding: 10, alignItems: "center" },
  tile: { width: "47%", borderRadius: 16, padding: 14, alignItems: "center", elevation: 1, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  tileIcon: { width: 54, height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, alignSelf: "flex-start" },
  dayBar: { flexDirection: "row", alignItems: "center", borderRadius: 14, paddingVertical: 4, marginBottom: 12 },
  strip: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12 },
  pendingRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  offline: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10, padding: 8, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
});
