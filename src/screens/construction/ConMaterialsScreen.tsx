import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useIsFocused } from "@react-navigation/native";
import { ActivityIndicator, Alert, AppState, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, FAB, SegmentedButtons, Snackbar, Text, TextInput } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import {
  dayKey, getMaterialsOverview, newRef, reverseMaterialTxn, setMinStock,
  type MaterialTxn, type StockRow, type TxnKind,
} from "../../api/construction";
import { pendingCon, pendingMaterials, saveCon } from "../../construction/conQueue";
import { formatInr } from "../../utils/formatCurrency";
import Sheet from "../../components/ui/Sheet";
import { CON, Card, Empty, OfflineNote, Pill, SyncStrip, styles } from "../../components/construction/ConUi";
import { fmtQty } from "./ConProjectScreen";
import { useCheer } from "../../components/construction/Cheer";
import ConProjectNav from "../../components/construction/ConProjectNav";

const KINDS: { id: TxnKind; label: string; color: string; icon: string }[] = [
  { id: "Received", label: "Received", color: CON.green, icon: "truck-delivery-outline" },
  { id: "Used", label: "Used", color: CON.sky, icon: "hammer-wrench" },
  { id: "Wasted", label: "Wasted", color: CON.red, icon: "delete-outline" },
  { id: "Returned", label: "Returned", color: CON.steel, icon: "keyboard-return" },
];
const COMMON = [
  { name: "Cement", unit: "Bag" }, { name: "Steel", unit: "Kg" }, { name: "M-sand", unit: "Cft" }, { name: "River sand", unit: "Cft" },
  { name: "Blue metal 20mm", unit: "Cft" }, { name: "Red bricks", unit: "Nos" }, { name: "Solid blocks", unit: "Nos" }, { name: "Water", unit: "Load" },
];
const OFFLINE_RETRY_MS = 30_000;

type Choice = { id: number; clientRef: string; name: string; unit: string; local?: boolean };
type Form = { kind: TxnKind; material: Choice | null; newName: string; newUnit: string; quantity: string; supplier: string; reference: string; rate: string; note: string };

/** Material in and out of a site. Entries are never edited: a wrong one is reversed, so the stock always adds up. */
export default function ConMaterialsScreen({ navigation, route }: MainStackProps<"ConMaterials">) {
  const { projectId } = route.params;
  const focused = useIsFocused();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const isAdmin = user?.userType === "CU";
  const [tab, setTab] = useState<"stock" | "entries">("stock");
  const [stock, setStock] = useState<StockRow[] | null>(null);
  const [txns, setTxns] = useState<MaterialTxn[]>([]);
  const [materials, setMaterials] = useState<Choice[]>([]);
  const [units, setUnits] = useState<string[]>(["Bag", "Kg", "Ton", "Cft", "Load", "Nos"]);
  const [waiting, setWaiting] = useState<string[]>([]);
  const [fromPhone, setFromPhone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const latestLoad = useRef<{ pending: boolean } | null>(null);
  const { cheer, cheerNode } = useCheer();
  /** Setting a material's low-stock level. */
  const [minEdit, setMinEdit] = useState<{ row: StockRow; value: string } | null>(null);
  const [minSaving, setMinSaving] = useState(false);
  const saveMin = async () => {
    if (!minEdit) return;
    const v = minEdit.value.trim() ? Number(minEdit.value) : null;
    if (v != null && !(v >= 0)) return setMessage(tx("Enter a number from 0 up."));
    setMinSaving(true);
    const r = await setMinStock(minEdit.row.materialId, v);
    setMinSaving(false);
    setMessage(tx(r.message));
    if (r.ok) {
      setMinEdit(null);
      void load(true);
    }
  };

  useLayoutEffect(() => navigation.setOptions({ title: tx("Materials") }), [navigation, tx]);

  const load = useCallback(async (checkServer = false) => {
    const request = { pending: true };
    latestLoad.current = request;
    try {
      const [s, t, m] = await getMaterialsOverview(projectId, checkServer);
      const [local, pending] = await Promise.all([pendingMaterials(), pendingCon()]);
      if (latestLoad.current !== request) return;
      setStock(s.ok ? s.data ?? [] : []);
      setTxns(t.ok ? t.data ?? [] : []);
      if (!s.ok) setMessage(tx(s.message));
      setFromPhone(!!(s.fromPhone || t.fromPhone));
      const serverMaterials = m.data?.items ?? [];
      const serverRefs = new Set(serverMaterials.map((item) => item.clientRef));
      setMaterials([...serverMaterials, ...local.filter((item) => !serverRefs.has(item.clientRef)).map((item) => ({ id: 0, ...item, local: true }))]);
      if (m.data?.units?.length) setUnits(m.data.units);
      setWaiting(pending.filter((p) => p.op === "materialTxn" && p.projectId === projectId).map((p) => p.label));
    } finally {
      request.pending = false;
      if (latestLoad.current === request) setRefreshing(false);
    }
  }, [projectId, tx]);

  useEffect(() => {
    void load();
    return () => { latestLoad.current = null; };
  }, [load]);

  useEffect(() => {
    if (!focused || !fromPhone) return;
    const retry = (state: string | null) => {
      if (state === "active" && !latestLoad.current?.pending) void load(true);
    };
    const subscription = AppState.addEventListener("change", retry);
    const timer = setInterval(() => retry(AppState.currentState), OFFLINE_RETRY_MS);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [focused, fromPhone, load]);

  const save = async () => {
    if (!form) return;
    const qty = Number(form.quantity);
    if (!(qty > 0)) return setMessage(tx("Enter the quantity."));
    let material = form.material;
    if (!material) {
      const name = form.newName.trim();
      if (name.length < 2) return setMessage(tx("Choose the material."));
      material = { id: 0, clientRef: newRef(), name, unit: form.newUnit || "Nos", local: true };
    }
    setSaving(true);
    if (material.id === 0 && !materials.some((m) => m.clientRef === material!.clientRef)) {
      const r = await saveCon("material", { id: 0, clientRef: material.clientRef, name: material.name, unit: material.unit }, `${tx("New material")}: ${material.name}`);
      if (!r.ok) {
        setSaving(false);
        return setMessage(tx(r.message));
      }
    }
    const label = `${tx(form.kind)} ${fmtQty(qty)} ${material.unit} ${material.name}`;
    const r = await saveCon("materialTxn", {
      clientRef: newRef(), projectId, materialId: material.id, materialClientRef: material.id ? undefined : material.clientRef,
      txnDate: dayKey(), kind: form.kind, quantity: qty, rate: form.rate ? Number(form.rate) : undefined,
      supplier: form.supplier || undefined, reference: form.reference || undefined, note: form.note || undefined,
    }, label, projectId);
    setSaving(false);
    if (!r.ok) return setMessage(tx(r.message));
    setForm(null);
    const icon = form.kind === "Received" ? "🚚" : form.kind === "Used" ? "🧱" : form.kind === "Wasted" ? "🗑️" : "↩️";
    cheer(icon, `${tx(form.kind)}: ${fmtQty(qty)} ${material.unit}`, `${material.name}${r.queued ? ` · ⏳ ${tx("sends when there is network")}` : ""}`, CON.steel);
    void load(!r.queued);
  };

  const reverse = (t: MaterialTxn) =>
    Alert.alert(tx("Reverse this entry?"), `${tx(t.kind)} ${fmtQty(Math.abs(t.quantity))} ${t.unit} ${t.material}\n\n${tx("A reversal entry is added; the original stays in the list.")}`, [
      { text: tx("Cancel"), style: "cancel" },
      {
        text: tx("Reverse"), style: "destructive",
        onPress: async () => {
          const r = await reverseMaterialTxn(t.id, "Wrong entry");
          setMessage(tx(r.message));
          if (r.ok) void load(true);
        },
      },
    ]);

  const kind = KINDS.find((k) => k.id === form?.kind);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ConProjectNav projectId={projectId} current="ConMaterials" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} />}>
        <SyncStrip onSent={load} />
        <OfflineNote show={fromPhone} />
        <SegmentedButtons value={tab} onValueChange={(v) => setTab(v as "stock" | "entries")} style={{ marginBottom: 12 }}
          buttons={[{ value: "stock", label: tx("Stock on site"), icon: "warehouse" }, { value: "entries", label: tx("Entries"), icon: "format-list-bulleted" }]} />

        {waiting.length > 0 && (
          <Card style={{ borderWidth: 1, borderColor: CON.amber }}>
            <Text style={{ color: CON.amber, fontWeight: "800", marginBottom: 4 }}>{tx("On this phone, not sent yet")}</Text>
            {waiting.map((w, i) => <Text key={i} style={{ color: c.text }}>⏳ {w}</Text>)}
          </Card>
        )}

        {stock === null ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : tab === "stock" ? (
          <Card>
            {stock.length === 0 ? (
              <Empty icon="dump-truck" title={tx("No material recorded yet")} text={tx("Add what arrives at the site and what is used.")} />
            ) : (
              <>
                <View style={[styles.row, { borderColor: c.border }]}>
                  <Text style={{ color: c.textMuted, flex: 1, fontSize: 12 }}>{tx("Material")}</Text>
                  <Text style={{ color: c.textMuted, width: 64, textAlign: "right", fontSize: 12 }}>{tx("In")}</Text>
                  <Text style={{ color: c.textMuted, width: 64, textAlign: "right", fontSize: 12 }}>{tx("Used")}</Text>
                  <Text style={{ color: c.textMuted, width: 80, textAlign: "right", fontSize: 12 }}>{tx("Balance")}</Text>
                </View>
                {stock.map((s) => (
                  <Pressable key={s.materialId} style={[styles.row, { borderColor: c.border }]} accessibilityRole="button"
                    accessibilityLabel={`${s.name}: ${tx("Low-stock warning")}`} onPress={() => setMinEdit({ row: s, value: s.minStock ? String(s.minStock) : "" })}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.text, fontWeight: "700" }}>{s.name}{s.low ? " ⚠️" : ""}</Text>
                      <Text style={{ color: s.low ? CON.red : c.textMuted, fontSize: 12, fontWeight: s.low ? "700" : "400" }}>
                        {s.unit}{s.wasted ? ` · ${tx("Wasted")} ${fmtQty(s.wasted)}` : ""}
                        {s.minStock ? ` · ${s.low ? tx("Low") : tx("Alert below")} ${fmtQty(s.minStock)}` : ""}
                      </Text>
                    </View>
                    <Text style={{ color: c.text, width: 64, textAlign: "right" }}>{fmtQty(s.received)}</Text>
                    <Text style={{ color: c.text, width: 64, textAlign: "right" }}>{fmtQty(s.used)}</Text>
                    <Text style={{ color: s.balance < 0 || s.low ? CON.red : c.text, width: 80, textAlign: "right", fontWeight: "900" }}>{fmtQty(s.balance)}</Text>
                  </Pressable>
                ))}
                <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 8 }}>
                  📦 {tx("Tap a material to be told when it runs low.")}
                </Text>
              </>
            )}
          </Card>
        ) : (
          <Card>
            {txns.length === 0 ? (
              <Empty icon="format-list-bulleted" title={tx("No entries yet")} />
            ) : (
              txns.map((t) => {
                const k = KINDS.find((x) => x.id === t.kind);
                const col = k?.color ?? CON.steel;
                return (
                  <View key={t.id} style={[styles.row, { borderColor: c.border, opacity: t.isReversed ? 0.5 : 1 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.text, fontWeight: "700" }}>{t.material}</Text>
                      <Text style={{ color: c.textMuted, fontSize: 12 }}>
                        {new Date(t.txnDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                        {t.supplier ? ` · ${t.supplier}` : ""}{t.reference ? ` · #${t.reference}` : ""}
                        {isAdmin && t.amount ? ` · ${formatInr(Math.abs(t.amount))}` : ""}
                      </Text>
                      {!!t.note && <Text style={{ color: c.textMuted, fontSize: 12 }}>{t.note}</Text>}
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <Pill text={tx(t.isReversed ? "Reversed" : t.kind)} color={col} />
                      <Text style={{ color: c.text, fontWeight: "900" }}>{t.quantity > 0 ? "+" : ""}{fmtQty(t.quantity)} {t.unit}</Text>
                    </View>
                    {t.kind !== "Reversal" && !t.isReversed && (isAdmin || t.createdBy === String(user?.primary_phone ?? "")) && (
                      <Button compact textColor={CON.red} onPress={() => reverse(t)}>{tx("Reverse")}</Button>
                    )}
                  </View>
                );
              })
            )}
          </Card>
        )}
      </ScrollView>

      <FAB icon="plus" label={tx("Add entry")} color="#fff" style={{ position: "absolute", right: 16, bottom: 24, backgroundColor: CON.accent }}
        onPress={() => setForm({ kind: "Received", material: null, newName: "", newUnit: "Bag", quantity: "", supplier: "", reference: "", rate: "", note: "" })} />

      <Sheet visible={!!form} title={tx("Material entry")} onClose={() => !saving && setForm(null)}>
        {form && (
          <View style={{ gap: 12 }}>
            <View style={styles.wrap}>
              {KINDS.map((k) => (
                <Chip key={k.id} icon={k.icon} selected={form.kind === k.id} onPress={() => setForm({ ...form, kind: k.id })}
                  style={form.kind === k.id ? { backgroundColor: `${k.color}26` } : undefined}>{tx(k.label)}</Chip>
              ))}
            </View>

            <Text style={{ color: c.textMuted }}>{tx("Material")}</Text>
            <View style={styles.wrap}>
              {materials.map((m) => (
                <Chip key={m.clientRef} selected={form.material?.clientRef === m.clientRef}
                  onPress={() => setForm({ ...form, material: form.material?.clientRef === m.clientRef ? null : m })}>
                  {m.name} ({m.unit}){m.local ? " ⏳" : ""}
                </Chip>
              ))}
            </View>
            {!form.material && (
              <>
                <TextInput mode="outlined" label={tx(materials.length ? "Or a new material" : "Material name")} value={form.newName}
                  onChangeText={(v) => setForm({ ...form, newName: v })} maxLength={100} />
                {!form.newName && materials.length < 4 && (
                  <View style={styles.wrap}>
                    {COMMON.filter((x) => !materials.some((m) => m.name.toLowerCase() === x.name.toLowerCase())).map((x) => (
                      <Chip key={x.name} compact onPress={() => setForm({ ...form, newName: x.name, newUnit: x.unit })}>{x.name}</Chip>
                    ))}
                  </View>
                )}
                {!!form.newName && (
                  <View style={styles.wrap}>
                    {units.map((u) => <Chip key={u} compact selected={form.newUnit === u} onPress={() => setForm({ ...form, newUnit: u })}>{tx(u)}</Chip>)}
                  </View>
                )}
              </>
            )}

            <TextInput mode="outlined" label={`${tx("Quantity")}${form.material ? ` (${form.material.unit})` : form.newName ? ` (${form.newUnit})` : ""}`}
              keyboardType="decimal-pad" value={form.quantity} onChangeText={(v) => setForm({ ...form, quantity: v.replace(/[^0-9.]/g, "") })} />
            {form.kind === "Received" && (
              <>
                <TextInput mode="outlined" label={tx("Supplier (optional)")} value={form.supplier} onChangeText={(v) => setForm({ ...form, supplier: v })} maxLength={100} />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <TextInput mode="outlined" label={tx("Bill / DC no.")} value={form.reference} onChangeText={(v) => setForm({ ...form, reference: v })} maxLength={60} style={{ flex: 1 }} />
                  <TextInput mode="outlined" label={tx("Rate ₹")} keyboardType="decimal-pad" value={form.rate}
                    onChangeText={(v) => setForm({ ...form, rate: v.replace(/[^0-9.]/g, "") })} style={{ width: 120 }} />
                </View>
              </>
            )}
            <TextInput mode="outlined" label={tx("Note (optional)")} value={form.note} onChangeText={(v) => setForm({ ...form, note: v })} maxLength={200} />
            <Button mode="contained" buttonColor={kind?.color ?? CON.accent} onPress={save} loading={saving} disabled={saving} contentStyle={{ height: 48 }} style={{ borderRadius: 12 }}>
              {tx("Save")}
            </Button>
          </View>
        )}
      </Sheet>
      <Sheet visible={!!minEdit} title={minEdit ? `📦 ${minEdit.row.name}` : ""} onClose={() => !minSaving && setMinEdit(null)}>
        {minEdit && (
          <View style={{ gap: 12 }}>
            <Text style={{ color: c.text }}>
              {tx("Warn me when the stock on a site falls below")} ({minEdit.row.unit}). {tx("Leave it empty for no warning.")}
            </Text>
            <TextInput mode="outlined" label={`${tx("Alert below")} (${minEdit.row.unit})`} keyboardType="decimal-pad" value={minEdit.value} autoFocus
              onChangeText={(v) => setMinEdit({ ...minEdit, value: v.replace(/[^0-9.]/g, "") })} />
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("Now on this site")}: {fmtQty(minEdit.row.balance)} {minEdit.row.unit}</Text>
            <Button mode="contained" buttonColor={CON.accent} onPress={() => void saveMin()} loading={minSaving} disabled={minSaving} style={{ borderRadius: 12 }}>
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
