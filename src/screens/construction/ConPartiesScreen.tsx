import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, SegmentedButtons, Snackbar, Text, TextInput } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import {
  dayKey, deletePartyEntry, getParties, getPartyLedger, getProjects, newRef,
  type ConProject, type Party, type PartyLedger, type PartyLine, type PartyList, type PartyType,
} from "../../api/construction";
import { saveCon } from "../../construction/conQueue";
import { shortDay } from "../../construction/periods";
import { formatInr } from "../../utils/formatCurrency";
import Sheet from "../../components/ui/Sheet";
import { Notice } from "../../components/ui/AuthUi";
import { useCheer } from "../../components/construction/Cheer";
import { CON, Card, Empty, OfflineNote, SectionTitle, Stat, SyncStrip, styles } from "../../components/construction/ConUi";

type Entry = { kind: "bill" | "payment"; name: string; projectId?: number; amount: string; text: string; reference: string; method: string };

/**
 * 🤝 Admin: everyone the company owes. Subcontractors: their bills for work done, payments and the balance.
 * Suppliers: material bought with a rate (from Materials), payments and the balance. Tap a name for the full account.
 */
export default function ConPartiesScreen({ navigation, route }: MainStackProps<"ConParties">) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [type, setType] = useState<PartyType>(route.params?.type ?? "Subcontractor");
  const [data, setData] = useState<PartyList | null>(null);
  const [fromPhone, setFromPhone] = useState(false);
  const [projects, setProjects] = useState<ConProject[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [ledger, setLedger] = useState<PartyLedger | null>(null);
  const [ledgerName, setLedgerName] = useState<string | null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [entryError, setEntryError] = useState("");
  const [saving, setSaving] = useState(false);
  const { cheer, cheerNode } = useCheer();

  useLayoutEffect(() => navigation.setOptions({ title: `🤝 ${tx("Subcontractors and suppliers")}` }), [navigation, tx]);

  useEffect(() => {
    void getProjects().then((r) => setProjects((r.data?.projects ?? []).filter((p) => p.isActive)));
  }, []);

  const load = useCallback(async () => {
    const r = await getParties(type);
    setRefreshing(false);
    if (r.ok && r.data) {
      setData(r.data);
      setFromPhone(!!r.fromPhone);
    } else setMessage(tx(r.message));
  }, [type, tx]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const openLedger = useCallback(async (name: string) => {
    setLedgerName(name);
    setLedger(null);
    const r = await getPartyLedger(type, name);
    if (r.ok && r.data) setLedger(r.data);
    else {
      setLedgerName(null);
      setMessage(tx(r.message));
    }
  }, [type, tx]);

  const newEntry = (kind: Entry["kind"], p?: Party) => {
    setEntryError("");
    setEntry({
      kind, name: p?.name ?? "", projectId: route.params?.projectId ?? (projects.length === 1 ? projects[0].id : undefined),
      amount: kind === "payment" && p && p.due > 0 ? String(Math.round(p.due)) : "", text: "", reference: "", method: "Cash",
    });
  };

  const saveEntry = async () => {
    if (!entry) return;
    const amount = Number(entry.amount);
    const name = entry.name.trim();
    if (!name) return setEntryError(tx(type === "Subcontractor" ? "Enter the subcontractor name." : "Enter the supplier name."));
    if (!(amount > 0)) return setEntryError(tx("Enter the amount."));
    if (entry.kind === "bill" && !entry.projectId) return setEntryError(tx("Choose the site."));
    setSaving(true);
    const r = entry.kind === "bill"
      ? await saveCon("partyBill", {
          clientRef: newRef(), projectId: entry.projectId, partyName: name, billDate: dayKey(), amount,
          workDone: entry.text.trim() || undefined, reference: entry.reference.trim() || undefined,
        }, `🤝 ${name}: ${tx("Bill")} ${formatInr(amount)}`, entry.projectId)
      : await saveCon("partyPayment", {
          clientRef: newRef(), partyType: type, partyName: name, projectId: entry.projectId, payDate: dayKey(), amount,
          method: entry.method, note: entry.text.trim() || undefined,
        }, `💸 ${name}: ${formatInr(amount)}`, entry.projectId);
    setSaving(false);
    if (!r.ok) return setEntryError(tx(r.message));
    setEntry(null);
    cheer(entry.kind === "bill" ? "🧾" : "💸", `${formatInr(amount)} · ${name}`,
      r.queued ? `⏳ ${tx("sends when there is network")}` : tx(entry.kind === "bill" ? "Bill noted" : "Payment noted"), CON.green);
    void load();
    if (ledgerName && ledgerName.toLowerCase() === name.toLowerCase()) void openLedger(name);
  };

  const removeLine = (l: PartyLine) => {
    if (l.kind === "purchase") return setMessage(tx("Material purchases are changed on the Materials page (Reverse)."));
    Alert.alert(tx("Remove this entry?"), `${l.text}: ${formatInr(l.billed || l.paid)}`, [
      { text: tx("Cancel"), style: "cancel" },
      {
        text: tx("Remove"), style: "destructive",
        onPress: async () => {
          const r = await deletePartyEntry(l.kind as "bill" | "payment", l.id);
          setMessage(tx(r.ok ? "Entry removed." : r.message));
          if (r.ok && ledgerName) {
            void openLedger(ledgerName);
            void load();
          }
        },
      },
    ]);
  };

  const isSub = type === "Subcontractor";

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <SyncStrip onSent={load} />
        <OfflineNote show={fromPhone} />
        <SegmentedButtons value={type} onValueChange={(v) => { setData(null); setType(v as PartyType); }} style={{ marginBottom: 12 }}
          buttons={[
            { value: "Subcontractor", label: `🤝 ${tx("Subcontractors")}` },
            { value: "Supplier", label: `🚚 ${tx("Suppliers")}` },
          ]} />
        {!data ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : (
          <>
            <View style={[styles.grid, { marginBottom: 14 }]}>
              <Stat icon="file-document-outline" value={formatInr(data.totals.billed)} label={tx(isSub ? "Billed" : "Bought")} color={CON.steel} />
              <Stat icon="cash-check" value={formatInr(data.totals.paid)} label={tx("Paid")} color={CON.green} />
              <Stat icon="cash-clock" value={formatInr(data.totals.due)} label={tx("Still to pay")} color={data.totals.due > 0 ? CON.red : CON.green} />
            </View>
            {!isSub && (
              <Text style={{ color: c.textMuted, marginBottom: 10, fontSize: 13 }}>
                {tx("Purchases come from Materials: material received with a rate and the supplier's name.")}
              </Text>
            )}
            {data.items.length === 0 ? (
              <Card>
                <Empty icon="handshake-outline" title={tx(isSub ? "No subcontractors yet" : "No suppliers yet")}
                  text={tx(isSub ? "Add a subcontractor's bill for work done, then note what you pay them." : "Add material received with the supplier and rate on the Materials page.")} />
              </Card>
            ) : (
              <>
                <SectionTitle icon={isSub ? "handshake-outline" : "truck-outline"} text={tx(isSub ? "Subcontractors" : "Suppliers")} />
                <Card>
                  {data.items.map((p) => (
                    <Pressable key={p.name} onPress={() => void openLedger(p.name)} accessibilityRole="button" accessibilityLabel={p.name}
                      style={[styles.row, { borderColor: c.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: c.text, fontWeight: "800" }}>{p.name}</Text>
                        <Text style={{ color: c.textMuted, fontSize: 12 }} numberOfLines={1}>
                          {tx(isSub ? "Billed" : "Bought")} {formatInr(p.billed)} · {tx("Paid")} {formatInr(p.paid)}{p.sites.length ? ` · ${p.sites.join(", ")}` : ""}
                        </Text>
                      </View>
                      <Text style={{ color: p.due > 0 ? CON.red : CON.green, fontWeight: "900" }}>
                        {p.due > 0 ? formatInr(p.due) : p.due < 0 ? `${tx("Paid ahead")} ${formatInr(-p.due)}` : "✅"}
                      </Text>
                    </Pressable>
                  ))}
                </Card>
              </>
            )}
          </>
        )}
      </ScrollView>

      <View style={{ position: "absolute", left: 16, right: 16, bottom: 16, flexDirection: "row", gap: 10 }}>
        {isSub && (
          <Button mode="contained" icon="file-document-edit-outline" buttonColor="#7c3aed" contentStyle={{ height: 52 }} style={{ borderRadius: 14, flex: 1 }}
            onPress={() => newEntry("bill")}>
            {tx("Add bill")}
          </Button>
        )}
        <Button mode="contained" icon="cash-fast" buttonColor={CON.green} contentStyle={{ height: 52 }} style={{ borderRadius: 14, flex: 1 }}
          onPress={() => newEntry("payment")}>
          {tx("Add payment")}
        </Button>
      </View>

      <Sheet visible={!!ledgerName} title={`${isSub ? "🤝" : "🚚"} ${ledgerName ?? ""}`} onClose={() => setLedgerName(null)}>
        {!ledger ? (
          <ActivityIndicator color={CON.accent} />
        ) : (
          <View style={{ gap: 10 }}>
            <View style={styles.grid}>
              <Stat icon="file-document-outline" value={formatInr(ledger.billed)} label={tx(isSub ? "Billed" : "Bought")} color={CON.steel} />
              <Stat icon="cash-check" value={formatInr(ledger.paid)} label={tx("Paid")} color={CON.green} />
              <Stat icon="cash-clock" value={formatInr(ledger.due)} label={tx("Still to pay")} color={ledger.due > 0 ? CON.red : CON.green} />
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {isSub && (
                <Button mode="contained-tonal" icon="file-document-edit-outline" style={{ flex: 1 }}
                  onPress={() => newEntry("bill", { name: ledger.name, billed: ledger.billed, paid: ledger.paid, due: ledger.due, entries: 0, sites: [] })}>
                  {tx("Add bill")}
                </Button>
              )}
              <Button mode="contained" icon="cash-fast" buttonColor={CON.green} style={{ flex: 1 }}
                onPress={() => newEntry("payment", { name: ledger.name, billed: ledger.billed, paid: ledger.paid, due: ledger.due, entries: 0, sites: [] })}>
                {tx("Pay")}
              </Button>
            </View>
            {ledger.lines.length === 0 ? (
              <Text style={{ color: c.textMuted }}>{tx("Nothing recorded yet")}</Text>
            ) : (
              ledger.lines.map((l) => (
                <View key={`${l.kind}-${l.id}`} style={[styles.row, { borderColor: c.border }]}>
                  <Text style={{ fontSize: 18 }}>{l.kind === "payment" ? "💸" : l.kind === "bill" ? "🧾" : "🧱"}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{l.kind === "payment" ? `${tx("Paid")} · ${tx(l.text)}` : l.text}</Text>
                    <Text style={{ color: c.textMuted, fontSize: 12 }}>
                      {shortDay(l.date)}{l.site ? ` · ${l.site}` : ""}{l.reference ? ` · ${l.reference}` : ""}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ color: l.paid ? CON.green : c.text, fontWeight: "900" }}>{l.paid ? `− ${formatInr(l.paid)}` : formatInr(l.billed)}</Text>
                    {l.kind !== "purchase" && <Button compact textColor={CON.red} onPress={() => removeLine(l)}>{tx("Remove")}</Button>}
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </Sheet>

      <Sheet visible={!!entry} title={entry?.kind === "bill" ? `🧾 ${tx("Subcontractor bill")}` : `💸 ${tx("Payment")}`} onClose={() => !saving && setEntry(null)}>
        {entry && (
          <View style={{ gap: 12 }}>
            {!!entryError && <Notice kind="error" text={entryError} />}
            <TextInput mode="outlined" label={tx(isSub ? "Subcontractor name" : "Supplier name")} value={entry.name} maxLength={100}
              onChangeText={(v) => setEntry({ ...entry, name: v })} />
            {!entry.name && data && data.items.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {data.items.slice(0, 12).map((p) => <Chip key={p.name} compact onPress={() => setEntry({ ...entry, name: p.name })}>{p.name}</Chip>)}
              </ScrollView>
            )}
            <Text style={{ color: c.textMuted }}>{tx(entry.kind === "bill" ? "Site" : "Site (optional)")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {projects.map((p) => (
                <Chip key={p.id} icon="crane" selected={entry.projectId === p.id}
                  onPress={() => setEntry({ ...entry, projectId: entry.projectId === p.id && entry.kind === "payment" ? undefined : p.id })}>{p.name}</Chip>
              ))}
            </ScrollView>
            <TextInput mode="outlined" label={tx("Amount ₹")} keyboardType="numeric" value={entry.amount}
              onChangeText={(v) => setEntry({ ...entry, amount: v.replace(/[^0-9.]/g, "") })} />
            {entry.kind === "bill" ? (
              <>
                <TextInput mode="outlined" label={tx("Work done (and measurement)")} value={entry.text} maxLength={300} multiline
                  onChangeText={(v) => setEntry({ ...entry, text: v })} />
                <TextInput mode="outlined" label={tx("Bill no. (optional)")} value={entry.reference} maxLength={60}
                  onChangeText={(v) => setEntry({ ...entry, reference: v })} />
              </>
            ) : (
              <>
                <View style={styles.wrap}>
                  {["Cash", "UPI", "Bank", "Cheque"].map((m) => <Chip key={m} compact selected={entry.method === m} onPress={() => setEntry({ ...entry, method: m })}>{tx(m)}</Chip>)}
                </View>
                <TextInput mode="outlined" label={tx("Note (optional)")} value={entry.text} maxLength={200} onChangeText={(v) => setEntry({ ...entry, text: v })} />
              </>
            )}
            <Button mode="contained" buttonColor={entry.kind === "bill" ? "#7c3aed" : CON.green} onPress={() => void saveEntry()} loading={saving} disabled={saving}
              contentStyle={{ height: 48 }} style={{ borderRadius: 12 }}>
              {tx(entry.kind === "bill" ? "Save bill" : "Save payment")}
            </Button>
          </View>
        )}
      </Sheet>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
      {cheerNode}
    </View>
  );
}
