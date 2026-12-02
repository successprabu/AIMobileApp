import React, { useCallback, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, FAB, Searchbar, Snackbar, Switch, Text, TextInput } from "react-native-paper";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { getWorkers, newRef, type ConWorker } from "../../api/construction";
import { pendingWorkers, saveCon } from "../../construction/conQueue";
import { formatInr } from "../../utils/formatCurrency";
import Sheet from "../../components/ui/Sheet";
import { CON, Card, Empty, OfflineNote, SyncStrip, styles } from "../../components/construction/ConUi";

type Form = {
  id: number;
  clientRef: string;
  name: string;
  phone: string;
  trade: string;
  workerType: "Own" | "Subcontractor";
  subcontractor: string;
  dailyWage: string;
  otRate: string;
  isActive: boolean;
};

/** The company's workers and their daily wage (wages are shown to the admin only). */
export default function ConWorkersScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const isAdmin = user?.userType === "CU";
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const [items, setItems] = useState<ConWorker[] | null>(null);
  const [local, setLocal] = useState<{ clientRef: string; name: string; trade?: string }[]>([]);
  const [trades, setTrades] = useState<string[]>(["Mason", "Helper", "Carpenter", "Bar bender", "Electrician", "Plumber", "Painter"]);
  const [search, setSearch] = useState("");
  const [fromPhone, setFromPhone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: tx("Workers") }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await getWorkers(true);
    setRefreshing(false);
    setItems(r.ok ? r.data?.items ?? [] : []);
    if (r.data?.trades?.length) setTrades(r.data.trades);
    setFromPhone(!!r.fromPhone);
    if (!r.ok) setMessage(tx(r.message));
    setLocal(await pendingWorkers());
  }, [tx]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const save = async () => {
    if (!form) return;
    if (form.name.trim().length < 2) return setMessage(tx("Enter the worker's name."));
    setSaving(true);
    const r = await saveCon("worker", {
      ...form, name: form.name.trim(), dailyWage: Number(form.dailyWage) || 0, otRate: Number(form.otRate) || 0,
    }, `${tx(form.id ? "Worker" : "New worker")}: ${form.name.trim()}`);
    setSaving(false);
    setMessage(tx(r.message));
    if (r.ok) {
      setForm(null);
      void load();
    }
  };

  const shown = (items ?? []).filter((w) => !search || `${w.name} ${w.trade ?? ""} ${w.subcontractor ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const active = (items ?? []).filter((w) => w.isActive).length;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <SyncStrip onSent={load} />
        <OfflineNote show={fromPhone} />
        <Text style={{ color: c.textMuted, marginBottom: 10 }}>{tx("{{n}} active workers. Everyone here can be marked on any of your sites.", { n: active })}</Text>
        {(items?.length ?? 0) > 8 && <Searchbar placeholder={tx("Search")} value={search} onChangeText={setSearch} style={{ marginBottom: 10 }} />}

        <Card style={{ paddingVertical: 4 }}>
          {items === null ? (
            <ActivityIndicator color={CON.accent} />
          ) : items.length + local.length === 0 ? (
            <Empty icon="account-hard-hat" title={tx("No workers yet")} text={tx("Add masons, helpers and subcontractor teams with their daily wage.")} />
          ) : (
            <>
              {local.map((w) => (
                <View key={w.clientRef} style={[styles.row, { borderColor: c.border }]}>
                  <Text style={{ color: c.text, flex: 1, fontWeight: "700" }}>{w.name} ⏳</Text>
                  <Text style={{ color: CON.amber, fontSize: 12 }}>{tx("Not sent yet")}</Text>
                </View>
              ))}
              {shown.map((w) => (
                <Pressable key={w.id} onPress={() => setForm({
                    id: w.id, clientRef: w.clientRef, name: w.name, phone: w.phone ?? "", trade: w.trade ?? "", workerType: w.workerType,
                    subcontractor: w.subcontractor ?? "", dailyWage: w.dailyWage ? String(w.dailyWage) : "", otRate: w.otRate ? String(w.otRate) : "", isActive: w.isActive,
                  })}
                  accessibilityRole="button" accessibilityLabel={`${tx("Edit")} ${w.name}`}
                  style={[styles.row, { borderColor: c.border, opacity: w.isActive ? 1 : 0.5 }]}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: `${CON.accent}22`, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: CON.accent, fontWeight: "900" }}>{w.name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{w.name}</Text>
                    <Text style={{ color: c.textMuted, fontSize: 12 }}>
                      {[w.trade ? tx(w.trade) : null, w.workerType === "Subcontractor" ? (w.subcontractor || tx("Subcontractor")) : null].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                  {isAdmin && w.dailyWage > 0 && <Text style={{ color: c.text, fontWeight: "800" }}>{formatInr(w.dailyWage)}/{tx("day")}</Text>}
                </Pressable>
              ))}
            </>
          )}
        </Card>
      </ScrollView>

      <FAB icon="account-plus-outline" label={tx("Add worker")} color="#fff" style={{ position: "absolute", right: 16, bottom: 24, backgroundColor: CON.accent }}
        onPress={() => setForm({ id: 0, clientRef: newRef(), name: "", phone: "", trade: "", workerType: "Own", subcontractor: "", dailyWage: "", otRate: "", isActive: true })} />

      <Sheet visible={!!form} title={tx(form?.id ? "Edit worker" : "Add worker")} onClose={() => !saving && setForm(null)}>
        {form && (
          <View style={{ gap: 12 }}>
            <TextInput mode="outlined" label={tx("Name")} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} maxLength={100} autoFocus={!form.id} />
            <TextInput mode="outlined" label={tx("Mobile (optional)")} keyboardType="phone-pad" value={form.phone}
              onChangeText={(v) => setForm({ ...form, phone: v.replace(/\D/g, "").slice(0, 15) })} />
            <Text style={{ color: c.textMuted }}>{tx("Work")}</Text>
            <View style={styles.wrap}>
              {trades.map((t) => <Chip key={t} compact selected={form.trade === t} onPress={() => setForm({ ...form, trade: form.trade === t ? "" : t })}>{tx(t)}</Chip>)}
            </View>
            <View style={styles.wrap}>
              <Chip selected={form.workerType === "Own"} onPress={() => setForm({ ...form, workerType: "Own" })}>{tx("Our worker")}</Chip>
              <Chip selected={form.workerType === "Subcontractor"} onPress={() => setForm({ ...form, workerType: "Subcontractor" })}>{tx("Subcontractor")}</Chip>
            </View>
            {form.workerType === "Subcontractor" && (
              <TextInput mode="outlined" label={tx("Subcontractor name")} value={form.subcontractor} onChangeText={(v) => setForm({ ...form, subcontractor: v })} maxLength={100} />
            )}
            {isAdmin && (
              <View style={{ flexDirection: "row", gap: 10 }}>
                <TextInput mode="outlined" label={tx("Daily wage ₹")} keyboardType="numeric" value={form.dailyWage} style={{ flex: 1 }}
                  onChangeText={(v) => setForm({ ...form, dailyWage: v.replace(/[^0-9.]/g, "") })} />
                <TextInput mode="outlined" label={tx("Overtime ₹/hour")} keyboardType="numeric" value={form.otRate} style={{ flex: 1 }}
                  onChangeText={(v) => setForm({ ...form, otRate: v.replace(/[^0-9.]/g, "") })} />
              </View>
            )}
            {form.id > 0 && (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: c.text }}>{tx(form.isActive ? "Working with us" : "Left (hidden from attendance)")}</Text>
                <Switch value={form.isActive} onValueChange={(v) => setForm({ ...form, isActive: v })} />
              </View>
            )}
            <Button mode="contained" buttonColor={CON.accent} onPress={save} loading={saving} disabled={saving} contentStyle={{ height: 48 }} style={{ borderRadius: 12 }}>
              {tx("Save")}
            </Button>
          </View>
        )}
      </Sheet>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
