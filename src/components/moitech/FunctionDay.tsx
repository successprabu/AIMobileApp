import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { Button, IconButton, SegmentedButtons, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { authGet } from "../../api/client";
import { PATHS } from "../../api/endpoints";
import type { FunctionListResponse, FunctionRecord } from "../../types/function";
import type { DuplicateEntry } from "../../types/transaction";
import { discardMoi, flushMoi, watchMoiQueue, type PendingMoi } from "../../utils/moiQueue";
import { formatInr } from "../../utils/formatCurrency";

/**
 * DigiMoi on the function day (same as the website's FunctionDay.jsx): which side is collecting (bride / groom),
 * the duplicate warning, receipts waiting to be sent when there is no network, and counting notes at handover.
 */

/** The function's two side names, or [] when it has one counter. */
export const sidesOf = (fn?: { sideNames?: string | null } | null) =>
  fn?.sideNames ? fn.sideNames.split("|").map((s) => s.trim()).filter(Boolean).slice(0, 2) : [];

/** The current function, kept on the phone too so the sides still work without network. */
export function useFunctionInfo(customerId: number, functionId: number) {
  const [fn, setFn] = useState<FunctionRecord | null>(null);
  useEffect(() => {
    if (!functionId) return;
    let live = true;
    const key = `moiFn:${functionId}`;
    void AsyncStorage.getItem(key).then((raw) => {
      if (live && raw) {
        try {
          setFn(JSON.parse(raw) as FunctionRecord);
        } catch {
          /* ignore */
        }
      }
    });
    void authGet<FunctionListResponse>(PATHS.MASTER_LIST_FUNCTION, { id: functionId, customer_id: customerId, function_name: "", current_page: 1, page_size: 50 })
      .then((r) => {
        const found = r.data?.functions?.find((f) => f.id === functionId);
        if (found && live) {
          setFn(found);
          void AsyncStorage.setItem(key, JSON.stringify(found));
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [customerId, functionId]);
  return fn;
}

/** The side this phone collects for, remembered per function (a helper usually stays at one counter). */
export function useSide(fn: FunctionRecord | null) {
  const sides = useMemo(() => sidesOf(fn), [fn]);
  const key = fn?.id ? `moiSide:${fn.id}` : null;
  const [side, setSideState] = useState("");
  useEffect(() => {
    if (!key) return;
    void AsyncStorage.getItem(key).then((s) => setSideState(s && sides.includes(s) ? s : ""));
  }, [key, sides]);
  const setSide = useCallback(
    (s: string) => {
      setSideState(s);
      if (key) void AsyncStorage.setItem(key, s);
    },
    [key],
  );
  return { sides, side, setSide };
}

export function SidePicker({ sides, value, onChange, error }: { sides: string[]; value: string; onChange: (s: string) => void; error?: boolean }) {
  const { theme } = useAppTheme();
  const tx = useTx();
  if (!sides.length) return null;
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ color: error ? theme.colors.danger : theme.colors.textMuted, fontSize: 12, fontWeight: "700", marginBottom: 6 }}>{tx("Collecting for")}</Text>
      <SegmentedButtons
        value={value}
        onValueChange={onChange}
        buttons={sides.map((s, i) => ({ value: s, label: s, icon: i === 0 ? "flower-outline" : "account-tie-outline" }))}
      />
      {error && <Text style={{ color: theme.colors.danger, fontSize: 12, marginTop: 4 }}>{tx("Choose which side this moi is for.")}</Text>}
    </View>
  );
}

/** The server sends times in UTC without a zone mark; read them as UTC so they show in local time. */
const time = (d?: string) => {
  if (!d) return "";
  const s = String(d);
  const at = new Date(/[zZ]$|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`);
  return at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
};

/** "Already entered?" with the earlier entry; shown in place of the save button until the helper decides. */
export function DuplicateCard({ dup, onCancel, onSaveAnyway }: { dup: DuplicateEntry; onCancel: () => void; onSaveAnyway: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  return (
    <View style={[styles.box, { borderColor: c.warning, backgroundColor: `${c.warning}14` }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <MaterialCommunityIcons name="content-copy" size={20} color={c.warning} />
        <Text style={{ color: c.text, fontWeight: "800", fontSize: 16 }}>{tx("Already entered?")}</Text>
      </View>
      <Text style={{ color: c.text, marginTop: 6 }}>{tx("The same name, village and amount is already in this function:")}</Text>
      <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: c.surface }}>
        <Text style={{ color: c.text, fontWeight: "700" }}>{[dup.initial, dup.name].filter(Boolean).join(". ")} · {dup.villageName}</Text>
        <Text style={{ color: c.text, fontWeight: "800", fontSize: 18 }}>{formatInr(dup.amount)}</Text>
        <Text style={{ color: c.textMuted, fontSize: 12 }}>
          {tx("Entered at {{time}}", { time: time(dup.createdDt) })}{dup.createdByName ? ` · ${dup.createdByName}` : ""}{dup.side ? ` · ${dup.side}` : ""}
        </Text>
      </View>
      <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 8 }}>{tx("Save again only if this person really gave moi twice.")}</Text>
      <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
        <Button textColor={c.warning} onPress={onSaveAnyway}>{tx("Save again")}</Button>
        <Button mode="contained" onPress={onCancel}>{tx("Do not save")}</Button>
      </View>
    </View>
  );
}

/** Receipts saved on the phone while offline: how many, send now, and any the server refused. Sends by itself when it can. */
export function OfflineStrip() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [items, setItems] = useState<PendingMoi[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const send = useCallback(async () => {
    setBusy(true);
    await flushMoi();
    setBusy(false);
  }, []);

  useEffect(() => watchMoiQueue(setItems), []);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && void flushMoi());
    const timer = setInterval(() => void flushMoi(), 30000);
    void flushMoi();
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  if (!items.length) return null;
  const total = items.reduce((s, i) => s + (Number(i.payload.amount) || 0), 0);
  const failed = items.some((i) => i.error);
  return (
    <View style={[styles.box, { borderColor: failed ? c.danger : c.warning, backgroundColor: `${failed ? c.danger : c.warning}12`, marginTop: 0, marginBottom: 12 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <MaterialCommunityIcons name="cloud-off-outline" size={22} color={failed ? c.danger : c.warning} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontWeight: "800" }}>{tx("{{n}} entries saved on this device ({{amount}})", { n: items.length, amount: formatInr(total) })}</Text>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("No internet. They are sent automatically when the connection is back.")}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
        <Button compact onPress={() => setOpen((v) => !v)}>{tx(open ? "Hide" : "Show")}</Button>
        <Button compact mode="contained" icon="cloud-upload-outline" loading={busy} disabled={busy} onPress={() => void send()}>{tx("Send now")}</Button>
      </View>
      {open &&
        items.map((i) => (
          <View key={i.payload.clientRef} style={[styles.row, { borderColor: i.error ? c.danger : c.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: "600" }} numberOfLines={1}>
                {[i.payload.initial, i.payload.name].filter(Boolean).join(". ")} · {i.payload.villageName} · {formatInr(i.payload.amount)}
              </Text>
              <Text style={{ color: i.error ? c.danger : c.textMuted, fontSize: 12 }}>{i.error ? tx(i.error) : `${tx("Saved at")} ${time(i.savedAt)}`}</Text>
            </View>
            {!!i.error && <IconButton icon="delete-outline" size={18} onPress={() => void discardMoi(i.payload.clientRef ?? "")} accessibilityLabel={tx("Remove")} />}
          </View>
        ))}
    </View>
  );
}

/** Moi per side (bride / groom) on the dashboard. */
export function SideTotals({ bySide }: { bySide?: { side: string; amount: number; count: number }[] }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  if (!bySide?.length) return null;
  const all = bySide.reduce((s, x) => s + (Number(x.amount) || 0), 0) || 1;
  const colors = ["#ec4899", "#6366f1", "#94a3b8"];
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 1, marginBottom: 6 }}>{tx("Moi by side").toUpperCase()}</Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {bySide.map((x, i) => (
          <View key={x.side} style={[styles.sideCard, { borderColor: c.border, backgroundColor: c.surface }]}>
            <Text style={{ color: colors[i] ?? colors[2], fontWeight: "800" }} numberOfLines={1}>{x.side === "Not marked" ? tx("Not marked") : x.side}</Text>
            <Text style={{ color: c.text, fontWeight: "800", fontSize: 18 }}>{formatInr(x.amount)}</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("{{n}} entries", { n: x.count })}</Text>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.border, marginTop: 6, overflow: "hidden" }}>
              <View style={{ width: `${(Number(x.amount) / all) * 100}%`, height: "100%", backgroundColor: colors[i] ?? colors[2] }} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ counting notes at handover */

export const NOTES = [500, 200, 100, 50, 20, 10];
export type Notes = Record<string, string>;
export const countTotal = (n: Notes) => NOTES.reduce((s, d) => s + d * (Number(n[d]) || 0), 0) + (Number(n.coins) || 0);
/** Only the notes entered, as the JSON the server keeps. */
export const notesJson = (n: Notes) =>
  countTotal(n) > 0 ? JSON.stringify(Object.fromEntries(Object.entries(n).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)]))) : "";

export function CashCount({ value, onChange, expected }: { value: Notes; onChange: (n: Notes) => void; expected?: number }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const total = countTotal(value);
  const diff = total - (expected ?? 0);
  const set = (k: string) => (v: string) => onChange({ ...value, [k]: v.replace(/\D/g, "").slice(0, 5) });
  return (
    <View style={[styles.box, { borderColor: c.border }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <MaterialCommunityIcons name="calculator-variant-outline" size={20} color={c.primary} />
        <Text style={{ color: c.text, fontWeight: "800" }}>{tx("Count the notes")}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {NOTES.map((n) => (
          <TextInput key={n} mode="outlined" dense label={`₹${n} ×`} keyboardType="number-pad" value={value[n] ?? ""} onChangeText={set(String(n))} style={{ width: "31%" }} />
        ))}
        <TextInput mode="outlined" dense label={tx("Coins (₹)")} keyboardType="number-pad" value={value.coins ?? ""} onChangeText={set("coins")} style={{ width: "31%" }} />
      </View>
      <View style={[styles.totals, { backgroundColor: diff === 0 ? `${c.success}1a` : `${c.warning}1f` }]}>
        <View>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("Counted")}</Text>
          <Text style={{ color: c.text, fontWeight: "800" }}>{formatInr(total)}</Text>
        </View>
        {expected != null && total > 0 && (
          <Text style={{ color: diff === 0 ? c.success : c.warning, fontWeight: "800" }}>
            {diff === 0 ? `✓ ${tx("Matches")}` : diff < 0 ? tx("Short by {{amount}}", { amount: formatInr(-diff) }) : tx("Extra {{amount}}", { amount: formatInr(diff) })}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 10, paddingLeft: 10, paddingVertical: 4, marginTop: 6 },
  sideCard: { flex: 1, padding: 12, borderRadius: 14, borderWidth: 1 },
  totals: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10, padding: 10, borderRadius: 10 },
});
