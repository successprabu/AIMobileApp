import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { Button, Chip, IconButton, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../../hooks/useAppTheme";
import { fmtDateTime, listPayments, saveCharges, type Booking, type ExtraCharge, type Mahal, type PaymentLine } from "../../api/mahal";
import { formatInr } from "../../utils/formatCurrency";
import { openWhatsApp, receiptMessage, shareReceiptPdf } from "../../utils/hallMessages";
import { useMessageLang, useTx } from "../../i18n/site";

/**
 * Payments and final settlement on a booking (same rules as the website, Account_UI src/components/mahal/Settlement.jsx):
 * PaymentsList – every payment and refund with its receipt number (share a PDF receipt or send it on WhatsApp);
 * ChargesEditor – the final bill after the event (electricity by meter reading, generator, extra hours, damage…).
 */

const money = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100;
export const num = (v: string) => v.replace(/[^\d.]/g, "");

/** What a booking adds up to: bill (rent − discount + extras), paid in, refunded, kept after cancelling. */
export function totalsOf(b: Booking | null) {
  const bill = money(b?.totalAmount) - money(b?.discount) + money(b?.extraAmount);
  const paid = money(b?.paid ?? money(b?.advance) + money(b?.rcdAmount));
  const refunded = money(b?.refundAmount);
  return { bill, paid, refunded, kept: Math.max(0, paid - refunded), refundable: Math.max(0, paid - refunded) };
}

/* ------------------------------------------------------------------ payments and receipts */

export function PaymentsList({ booking, hall, reloadKey, onError }: { booking: Booking; hall?: Mahal | null; reloadKey: number; onError: (m: string) => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const lang = useMessageLang();
  const [data, setData] = useState<{ items: PaymentLine[]; unlogged: number } | null>(null);
  const [sharing, setSharing] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void listPayments(booking.id).then((r) => live && setData(r.ok && r.data ? r.data : { items: [], unlogged: 0 }));
    return () => {
      live = false;
    };
  }, [booking.id, reloadKey]);

  if (!data) return <ActivityIndicator style={{ marginTop: 12 }} color={c.primary} />;
  if (!data.items.length && !(data.unlogged > 0)) return null;

  const pdf = async (p: PaymentLine) => {
    setSharing(p.id);
    try {
      await shareReceiptPdf(p, booking, hall);
    } catch {
      onError(tx("Could not make the invoice PDF. Please try again."));
    }
    setSharing(null);
  };
  const wa = async (p: PaymentLine) => {
    if (!(await openWhatsApp(booking.primary_phone, receiptMessage(p, booking, hall?.mahalName || booking.mahalName || "", lang)))) onError(tx("Could not open WhatsApp."));
  };

  return (
    <View style={{ marginTop: 14 }}>
      <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 1, marginBottom: 6 }}>{tx("Payments and receipts").toUpperCase()}</Text>
      {data.unlogged > 0 && (
        <View style={[styles.row, { borderColor: c.border }]}>
          <Text style={{ color: c.textMuted, flex: 1 }}>{tx("Paid earlier")}</Text>
          <Text style={{ color: c.text, fontWeight: "700" }}>{formatInr(data.unlogged)}</Text>
        </View>
      )}
      {data.items.map((p) => {
        const refund = p.kind === "Refund";
        return (
          <View key={p.id} style={[styles.row, { borderColor: refund ? c.danger : c.border, backgroundColor: refund ? `${c.danger}0d` : "transparent" }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: refund ? c.danger : c.text, fontWeight: "800" }}>
                {refund ? "− " : ""}{formatInr(p.amount)}
                <Text style={{ color: c.textMuted, fontWeight: "400", fontSize: 12 }}> · {tx(refund ? "Refund" : "Payment")}{p.payMethod ? ` · ${p.payMethod}` : ""}{p.online ? ` · ${tx("Online")}` : ""}</Text>
              </Text>
              <Text style={{ color: c.textMuted, fontSize: 12 }} numberOfLines={1}>{p.receiptNo} · {fmtDateTime(p.date)}{p.note ? ` · ${p.note}` : ""}</Text>
            </View>
            {sharing === p.id ? (
              <ActivityIndicator style={{ marginHorizontal: 12 }} color={c.primary} />
            ) : (
              <IconButton icon="file-pdf-box" size={20} onPress={() => void pdf(p)} accessibilityLabel={tx("Print receipt")} />
            )}
            <IconButton icon="whatsapp" iconColor="#16a34a" size={20} onPress={() => void wa(p)} accessibilityLabel={tx("Send receipt on WhatsApp")} />
          </View>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ final bill after the event */

type Line = { key: string; name: string; meter: boolean; qty: string; rate: string; meterFrom: string; meterTo: string; note: string };
const PRESETS: { name: string; meter?: boolean }[] = [
  { name: "Electricity (EB)", meter: true },
  { name: "Generator" },
  { name: "Extra hours" },
  { name: "Cleaning" },
  { name: "Damage / breakage" },
  { name: "Other" },
];
const newKey = () => Math.random().toString(36).slice(2);
const lineQty = (l: Line) => (l.meter ? Math.max(0, money(l.meterTo) - money(l.meterFrom)) : money(l.qty));
const lineAmount = (l: Line) => money(lineQty(l) * money(l.rate));
const fromSaved = (x: ExtraCharge): Line => ({
  key: newKey(),
  name: x.name,
  meter: x.meterFrom != null && x.meterTo != null,
  qty: x.qty != null ? String(x.qty) : "1",
  rate: x.rate != null ? String(x.rate) : "",
  meterFrom: x.meterFrom != null ? String(x.meterFrom) : "",
  meterTo: x.meterTo != null ? String(x.meterTo) : "",
  note: x.note ?? "",
});

export function ChargesEditor({ booking, hall, onCancel, onSaved }: { booking: Booking; hall?: Mahal | null; onCancel: () => void; onSaved: (b: Booking, msg: string) => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [lines, setLines] = useState<Line[]>(() => (booking.extraCharges ?? []).map(fromSaved));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const total = useMemo(() => lines.reduce((s, l) => s + lineAmount(l), 0), [lines]);
  const t = totalsOf(booking);
  const newBalance = Math.max(0, t.bill - money(booking.extraAmount) + total - t.paid);

  const set = (key: string, k: keyof Line) => (v: string) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, [k]: k === "name" || k === "note" ? v : num(v) } : l)));
  const add = (p: { name: string; meter?: boolean }) =>
    setLines((ls) => [
      ...ls,
      { key: newKey(), name: p.name === "Other" ? "" : tx(p.name), meter: !!p.meter, qty: p.meter ? "" : "1", rate: p.meter && hall?.ebUnitRate ? String(hall.ebUnitRate) : "", meterFrom: "", meterTo: "", note: "" },
    ]);

  const save = async () => {
    setBusy(true);
    setError("");
    const r = await saveCharges(
      booking.id,
      lines
        .filter((l) => l.name.trim())
        .map((l) => ({
          name: l.name.trim(),
          qty: l.meter ? undefined : money(l.qty),
          rate: money(l.rate),
          meterFrom: l.meter ? money(l.meterFrom) : undefined,
          meterTo: l.meter ? money(l.meterTo) : undefined,
          note: l.note.trim() || undefined,
        })),
    );
    setBusy(false);
    if (r.ok && r.data) onSaved(r.data, tx(r.message));
    else setError(tx(r.message));
  };

  return (
    <View style={[styles.box, { borderColor: c.warning, backgroundColor: `${c.warning}0d` }]}>
      <Text style={{ color: c.text, fontWeight: "800", fontSize: 16 }}>{tx("Final bill after the event")}</Text>
      <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 2 }}>
        {tx("Add what is charged after the event: electricity by meter reading, generator, extra hours, cleaning or damage. It is added to the balance and the invoice.")}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} keyboardShouldPersistTaps="handled">
        {PRESETS.map((p) => (
          <Chip key={p.name} icon={p.meter ? "flash-outline" : "plus"} onPress={() => add(p)} style={{ marginRight: 6 }} compact>
            {tx(p.name)}
          </Chip>
        ))}
      </ScrollView>

      {lines.map((l) => (
        <View key={l.key} style={[styles.line, { borderColor: l.meter ? c.warning : c.border, backgroundColor: c.surface }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {l.meter && <MaterialCommunityIcons name="flash" size={18} color={c.warning} />}
            <TextInput mode="outlined" dense label={tx("Charge")} value={l.name} onChangeText={set(l.key, "name")} style={{ flex: 1 }} maxLength={60} />
            <Text style={{ color: c.text, fontWeight: "800", minWidth: 72, textAlign: "right" }}>{formatInr(lineAmount(l))}</Text>
            <IconButton icon="delete-outline" size={20} onPress={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} accessibilityLabel={tx("Remove")} />
          </View>
          {l.meter ? (
            <View style={{ flexDirection: "row", gap: 6, marginTop: 6, alignItems: "center" }}>
              <TextInput mode="outlined" dense label={tx("Opening reading")} keyboardType="numeric" value={l.meterFrom} onChangeText={set(l.key, "meterFrom")} style={{ flex: 1 }} />
              <TextInput mode="outlined" dense label={tx("Closing reading")} keyboardType="numeric" value={l.meterTo} onChangeText={set(l.key, "meterTo")} style={{ flex: 1 }}
                error={l.meterTo !== "" && l.meterFrom !== "" && money(l.meterTo) < money(l.meterFrom)} />
              <TextInput mode="outlined" dense label={tx("₹ per unit")} keyboardType="numeric" value={l.rate} onChangeText={set(l.key, "rate")} style={{ width: 92 }} />
            </View>
          ) : (
            <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
              <TextInput mode="outlined" dense label={tx("Qty")} keyboardType="numeric" value={l.qty} onChangeText={set(l.key, "qty")} style={{ width: 70 }} />
              <TextInput mode="outlined" dense label={tx("Rate (₹)")} keyboardType="numeric" value={l.rate} onChangeText={set(l.key, "rate")} style={{ width: 100 }} />
              <TextInput mode="outlined" dense label={tx("Note (optional)")} value={l.note} onChangeText={set(l.key, "note")} style={{ flex: 1 }} maxLength={120} />
            </View>
          )}
          {l.meter && <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 4 }}>{tx("{{n}} units", { n: lineQty(l) })}</Text>}
        </View>
      ))}
      {!lines.length && <Text style={{ color: c.textMuted, textAlign: "center", paddingVertical: 10 }}>{tx("No extra charges. Tap a button above to add one.")}</Text>}

      <View style={[styles.totals, { backgroundColor: c.surface }]}>
        <View>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("Extra charges")}</Text>
          <Text style={{ color: c.text, fontWeight: "800" }}>{formatInr(total)}</Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("New balance")}</Text>
          <Text style={{ color: c.warning, fontWeight: "800" }}>{formatInr(newBalance)}</Text>
        </View>
      </View>
      {!hall?.ebUnitRate && lines.some((l) => l.meter) && (
        <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 6 }}>{tx("Tip: save your price per unit in My mahals → Billing so it fills in by itself.")}</Text>
      )}
      {!!error && <Text style={{ color: c.danger, marginTop: 8 }}>{error}</Text>}
      <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
        <Button onPress={onCancel} disabled={busy}>{tx("Close")}</Button>
        <Button mode="contained" onPress={() => void save()} loading={busy} disabled={busy}>{tx("Save final bill")}</Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 12, paddingLeft: 12, paddingVertical: 4, marginBottom: 6, minHeight: 48 },
  box: { marginTop: 14, padding: 14, borderRadius: 14, borderWidth: 1 },
  line: { marginTop: 10, padding: 10, borderRadius: 12, borderWidth: 1 },
  totals: { flexDirection: "row", justifyContent: "space-between", marginTop: 12, padding: 12, borderRadius: 12 },
});
