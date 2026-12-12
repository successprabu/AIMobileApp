import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, Snackbar, Text, TextInput } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import {
  dayKey, deleteExpense, EXPENSE_CATEGORIES, getExpenses, getProjects, newRef,
  type ConExpense, type ConProject, type ExpenseList,
} from "../../api/construction";
import { saveCon } from "../../construction/conQueue";
import { PERIODS, periodRange, shortDay, type Period } from "../../construction/periods";
import { shareWorkbook } from "../../export/reportExport";
import { formatInr } from "../../utils/formatCurrency";
import Sheet from "../../components/ui/Sheet";
import { Notice } from "../../components/ui/AuthUi";
import { useCheer } from "../../components/construction/Cheer";
import { CON, Card, Empty, OfflineNote, SectionTitle, Stat, SyncStrip, styles } from "../../components/construction/ConUi";
import ConProjectNav from "../../components/construction/ConProjectNav";

/** Emoji for each expense category (the category name itself is translated). */
export const EXPENSE_EMOJI: Record<string, string> = {
  Machinery: "🚜", Transport: "🚚", Fuel: "⛽", Tools: "🛠️", Food: "🍱", Utilities: "💡", Rent: "🏠", "Petty cash": "👛", Other: "🧾",
};

type Form = { category: string; amount: string; paidTo: string; method: string; reference: string; note: string; daysAgo: number };
const EMPTY: Form = { category: "Machinery", amount: "", paidTo: "", method: "Cash", reference: "", note: "", daysAgo: 0 };

/**
 * 🧾 Other site costs: machine hire, transport, diesel, tools, food and tea, petty cash. Site staff add what they pay at
 * the site (works offline) and see their own entries; the admin sees every site's.
 */
export default function ConExpensesScreen({ navigation, route }: MainStackProps<"ConExpenses">) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const isAdmin = user?.userType === "CU";
  const me = String(user?.primary_phone ?? "");
  const [projectId, setProjectId] = useState<number | undefined>(route.params?.projectId);
  const [projects, setProjects] = useState<ConProject[]>([]);
  const [period, setPeriod] = useState<Period>("thisMonth");
  const [data, setData] = useState<ExpenseList | null>(null);
  const [fromPhone, setFromPhone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const { cheer, cheerNode } = useCheer();

  useLayoutEffect(() => navigation.setOptions({ title: `🧾 ${tx("Expenses")}` }), [navigation, tx]);

  useEffect(() => {
    void getProjects().then((r) => {
      const list = (r.data?.projects ?? []).filter((p) => p.isActive);
      setProjects(list);
      // Site staff always work on one site.
      if (!isAdmin && !route.params?.projectId && list[0]) setProjectId(list[0].id);
    });
  }, [isAdmin, route.params?.projectId]);

  const { from, to } = useMemo(() => periodRange(period), [period]);
  const load = useCallback(async () => {
    if (!isAdmin && !projectId) return;
    setLoading(true);
    const r = await getExpenses({ projectId, from, to });
    setLoading(false);
    setRefreshing(false);
    if (r.ok && r.data) {
      setData(r.data);
      setFromPhone(!!r.fromPhone);
    } else setMessage(tx(r.message));
  }, [isAdmin, projectId, from, to, tx]);
  useEffect(() => {
    void load();
  }, [load]);

  const site = projects.find((p) => p.id === projectId);

  const save = async () => {
    if (!form) return;
    const amount = Number(form.amount);
    if (!projectId) return setFormError(tx("Choose a site"));
    if (!(amount > 0)) return setFormError(tx("Enter the amount."));
    const day = new Date();
    day.setDate(day.getDate() - form.daysAgo);
    setSaving(true);
    const r = await saveCon("expense", {
      clientRef: newRef(), projectId, expenseDate: dayKey(day), category: form.category, amount,
      paidTo: form.paidTo.trim() || undefined, method: form.method, reference: form.reference.trim() || undefined, note: form.note.trim() || undefined,
    }, `${EXPENSE_EMOJI[form.category] ?? "🧾"} ${tx(form.category)} ${formatInr(amount)}${site ? ` · ${site.name}` : ""}`, projectId);
    setSaving(false);
    if (!r.ok) return setFormError(tx(r.message));
    setForm(null);
    cheer(EXPENSE_EMOJI[form.category] ?? "🧾", `${formatInr(amount)} · ${tx(form.category)}`,
      r.queued ? `⏳ ${tx("sends when there is network")}` : tx("Expense noted"), CON.green);
    void load();
  };

  const remove = (e: ConExpense) =>
    Alert.alert(tx("Remove this expense?"), `${tx(e.category)}: ${formatInr(e.amount)}`, [
      { text: tx("Cancel"), style: "cancel" },
      {
        text: tx("Remove"), style: "destructive",
        onPress: async () => {
          const r = await deleteExpense(e.id);
          setMessage(tx(r.ok ? "Expense removed." : r.message));
          if (r.ok) void load();
        },
      },
    ]);

  const canRemove = (e: ConExpense) =>
    isAdmin || (e.createdBy === me && e.expenseDate.slice(0, 10) >= dayKey(new Date(Date.now() - 86400000)));

  const shareExcel = async () => {
    if (!data) return;
    try {
      await shareWorkbook(
        [
          {
            name: "Expenses",
            rows: data.items.map((e) => ({
              Date: e.expenseDate.slice(0, 10), Site: e.project, Category: e.category, Amount: e.amount,
              "Paid to": e.paidTo ?? "", Method: e.method ?? "", "Bill no.": e.reference ?? "", Note: e.note ?? "",
            })),
          },
          { name: "By category", rows: data.byCategory.map((g) => ({ Category: g.category, Entries: g.count, Amount: g.amount })) },
        ],
        `Expenses_${from}_${to}.xlsx`
      );
    } catch {
      setMessage(tx("The file could not be made."));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {!!route.params?.projectId && <ConProjectNav projectId={route.params.projectId} current="ConExpenses" />}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <SyncStrip onSent={load} />
        <OfflineNote show={fromPhone} />
        <View style={[styles.wrap, { marginBottom: 8 }]}>
          {PERIODS.map((p) => <Chip key={p.id} selected={period === p.id} onPress={() => setPeriod(p.id)}>{tx(p.label)}</Chip>)}
        </View>
        {(isAdmin || projects.length > 1) && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
            {isAdmin && <Chip icon="home-city-outline" selected={!projectId} onPress={() => setProjectId(undefined)}>{tx("All sites")}</Chip>}
            {projects.map((p) => <Chip key={p.id} icon="crane" selected={projectId === p.id} onPress={() => setProjectId(p.id)}>{p.name}</Chip>)}
          </ScrollView>
        )}
        <Text style={{ color: c.textMuted, marginBottom: 10 }}>📅 {shortDay(from)} – {shortDay(to)}</Text>

        {loading && !data ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : !data || data.items.length === 0 ? (
          <Card>
            <Empty icon="receipt" title={`🧾 ${tx("No expenses in these days")}`}
              text={tx("Machine hire, transport, diesel, food and tea, petty cash: note them here so the site's real cost is known.")} />
          </Card>
        ) : (
          <>
            <View style={[styles.grid, { marginBottom: 14 }]}>
              <Stat icon="cash-minus" value={formatInr(data.total)} label={tx(isAdmin ? "Spent in these days" : "Added by you")} color={CON.red} />
              <Stat icon="format-list-numbered" value={data.items.length} label={tx("Entries")} color={CON.steel} />
            </View>
            {isAdmin && (
              <Button mode="contained" icon="microsoft-excel" buttonColor={CON.green} onPress={() => void shareExcel()} style={{ borderRadius: 12, marginBottom: 14 }}>
                {tx("Excel")}
              </Button>
            )}

            <SectionTitle icon="shape-outline" text={`📊 ${tx("By category")}`} />
            <Card>
              {data.byCategory.map((g) => (
                <View key={g.category} style={[styles.row, { borderColor: c.border }]}>
                  <Text style={{ fontSize: 20 }}>{EXPENSE_EMOJI[g.category] ?? "🧾"}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{tx(g.category)}</Text>
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: `${CON.accent}22`, marginTop: 4 }}>
                      <View style={{ height: 6, borderRadius: 3, backgroundColor: CON.accent, width: `${Math.max(3, Math.round((g.amount / Math.max(1, data.total)) * 100))}%` }} />
                    </View>
                  </View>
                  <Text style={{ color: c.text, fontWeight: "900" }}>{formatInr(g.amount)}</Text>
                </View>
              ))}
            </Card>

            <SectionTitle icon="receipt" text={`🧾 ${tx("Entries")}`} />
            <Card>
              {data.items.map((e) => (
                <View key={e.id} style={[styles.row, { borderColor: c.border }]}>
                  <Text style={{ fontSize: 20 }}>{EXPENSE_EMOJI[e.category] ?? "🧾"}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{tx(e.category)}{e.paidTo ? ` · ${e.paidTo}` : ""}</Text>
                    <Text style={{ color: c.textMuted, fontSize: 12 }}>
                      {shortDay(e.expenseDate)}{!projectId ? ` · ${e.project}` : ""}{e.method ? ` · ${tx(e.method)}` : ""}
                      {e.reference ? ` · #${e.reference}` : ""}{e.note ? ` · ${e.note}` : ""}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ color: c.text, fontWeight: "900" }}>{formatInr(e.amount)}</Text>
                    {canRemove(e) && <Button compact textColor={CON.red} onPress={() => remove(e)}>{tx("Remove")}</Button>}
                  </View>
                </View>
              ))}
            </Card>
          </>
        )}
      </ScrollView>

      <View style={{ position: "absolute", left: 16, right: 16, bottom: 16 }}>
        <Button mode="contained" icon="plus" buttonColor={CON.accent} contentStyle={{ height: 52 }} style={{ borderRadius: 14 }}
          onPress={() => { setFormError(""); setForm({ ...EMPTY }); }} disabled={!projectId}>
          {projectId ? tx("Add expense") : tx("Choose a site to add an expense")}
        </Button>
      </View>

      <Sheet visible={!!form} title={`🧾 ${tx("Add expense")}${site ? ` · ${site.name}` : ""}`} onClose={() => !saving && setForm(null)}>
        {form && (
          <View style={{ gap: 12 }}>
            {!!formError && <Notice kind="error" text={formError} />}
            <View style={styles.wrap}>
              {EXPENSE_CATEGORIES.map((k) => (
                <Chip key={k} selected={form.category === k} onPress={() => setForm({ ...form, category: k })}>{`${EXPENSE_EMOJI[k] ?? ""} ${tx(k)}`}</Chip>
              ))}
            </View>
            <TextInput mode="outlined" label={tx("Amount ₹")} keyboardType="numeric" value={form.amount} autoFocus
              onChangeText={(v) => setForm({ ...form, amount: v.replace(/[^0-9.]/g, "") })} />
            <TextInput mode="outlined" label={tx("Paid to (optional)")} value={form.paidTo} maxLength={100} onChangeText={(v) => setForm({ ...form, paidTo: v })} />
            <View style={styles.wrap}>
              {["Cash", "UPI", "Bank"].map((m) => <Chip key={m} compact selected={form.method === m} onPress={() => setForm({ ...form, method: m })}>{tx(m)}</Chip>)}
            </View>
            <View style={styles.wrap}>
              {[0, 1, 2].map((n) => (
                <Chip key={n} compact selected={form.daysAgo === n} onPress={() => setForm({ ...form, daysAgo: n })}>
                  {n === 0 ? tx("Today") : n === 1 ? tx("Yesterday") : tx("{{n}} days ago", { n })}
                </Chip>
              ))}
            </View>
            <TextInput mode="outlined" label={tx("Bill / DC no.")} value={form.reference} maxLength={60} onChangeText={(v) => setForm({ ...form, reference: v })} />
            <TextInput mode="outlined" label={tx("Note (optional)")} value={form.note} maxLength={200} onChangeText={(v) => setForm({ ...form, note: v })} />
            <Button mode="contained" buttonColor={CON.green} onPress={() => void save()} loading={saving} disabled={saving} contentStyle={{ height: 48 }} style={{ borderRadius: 12 }}>
              {tx("Save expense")}
            </Button>
          </View>
        )}
      </Sheet>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
      {cheerNode}
    </View>
  );
}
