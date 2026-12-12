import React, { useCallback, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Button, ProgressBar, Snackbar, Text } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { getCostsAll, getCostsSite, type CostsAll, type CostsSite, type CostSplit } from "../../api/construction";
import { shareWorkbook } from "../../export/reportExport";
import { formatInr } from "../../utils/formatCurrency";
import { CON, Card, Empty, OfflineNote, Pill, SectionTitle, Stat, styles } from "../../components/construction/ConUi";
import ConProjectNav from "../../components/construction/ConProjectNav";
import { EXPENSE_EMOJI } from "./ConExpensesScreen";

const PARTS: { key: keyof CostSplit; label: string; emoji: string; color: string }[] = [
  { key: "labour", label: "Labour", emoji: "👷", color: CON.accent },
  { key: "materials", label: "Materials", emoji: "🧱", color: CON.steel },
  { key: "subcontract", label: "Subcontractors", emoji: "🤝", color: "#7c3aed" },
  { key: "expenses", label: "Other expenses", emoji: "🧾", color: CON.sky },
];

/** Colour for "% of budget spent": green, orange from 80%, red from 100%. */
export const budgetColor = (pct?: number | null) => (pct == null ? CON.steel : pct >= 100 ? CON.red : pct >= 80 ? CON.amber : CON.green);

const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short" });

/**
 * 📊 Admin: what a site has cost so far (wages, materials bought, subcontractor bills, other expenses) against its
 * budget, month by month. Opened without a site: every site side by side.
 */
export default function ConCostsScreen({ navigation, route }: MainStackProps<"ConCosts">) {
  const projectId = route.params?.projectId;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [site, setSite] = useState<CostsSite | null>(null);
  const [all, setAll] = useState<CostsAll | null>(null);
  const [fromPhone, setFromPhone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: `📊 ${tx("Budget and costs")}` }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = projectId ? await getCostsSite(projectId) : await getCostsAll();
    setRefreshing(false);
    if (!r.ok || !r.data) return setMessage(tx(r.message));
    setFromPhone(!!r.fromPhone);
    if (projectId) setSite(r.data as CostsSite);
    else setAll(r.data as CostsAll);
  }, [projectId, tx]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const shareExcel = async () => {
    try {
      if (site) {
        await shareWorkbook(
          [
            { name: "Summary", rows: [{ Site: site.project.name, Budget: site.project.budget ?? "", Labour: site.labour, Materials: site.materials, Subcontractors: site.subcontract, "Other expenses": site.expenses, Spent: site.spent, "% of budget": site.budgetPct ?? "", Left: site.left ?? "" }] },
            { name: "Months", rows: site.months.map((m) => ({ Month: m.month, Labour: m.labour, Materials: m.materials, Subcontractors: m.subcontract, "Other expenses": m.expenses, Total: m.total })) },
            { name: "Expenses", rows: site.byCategory.map((x) => ({ Category: x.category, Amount: x.amount })) },
            { name: "Materials", rows: site.topMaterials.map((x) => ({ Material: x.material, Amount: x.amount })) },
          ],
          `Costs_${site.project.name.replace(/[^\w]+/g, "_")}.xlsx`
        );
      } else if (all) {
        await shareWorkbook(
          [{ name: "Sites", rows: all.sites.map((s) => ({ Site: s.name, Status: s.status, Budget: s.budget ?? "", Labour: s.labour, Materials: s.materials, Subcontractors: s.subcontract, "Other expenses": s.expenses, Spent: s.spent, "% of budget": s.budgetPct ?? "", Left: s.left ?? "", "Work done %": s.progressPct })) }],
          "Site_costs.xlsx"
        );
      }
    } catch {
      setMessage(tx("The file could not be made."));
    }
  };

  const Split = ({ d }: { d: CostSplit & { spent: number } }) => (
    <Card>
      {PARTS.map((p) => {
        const v = d[p.key];
        return (
          <View key={p.key} style={[styles.row, { borderColor: c.border }]}>
            <Text style={{ fontSize: 20 }}>{p.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: "700" }}>{tx(p.label)}</Text>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: `${p.color}22`, marginTop: 4 }}>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: p.color, width: `${d.spent > 0 ? Math.max(2, Math.round((v / d.spent) * 100)) : 0}%` }} />
              </View>
            </View>
            <Text style={{ color: c.text, fontWeight: "900" }}>{formatInr(v)}</Text>
          </View>
        );
      })}
    </Card>
  );

  const Budget = ({ budget, spent, pct, left }: { budget?: number | null; spent: number; pct?: number | null; left?: number | null }) => (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ color: c.text, fontWeight: "900", fontSize: 22, flex: 1 }}>{formatInr(spent)}</Text>
        {pct != null && <Pill text={`${pct}% ${tx("of budget")}`} color={budgetColor(pct)} />}
      </View>
      {budget ? (
        <>
          <ProgressBar progress={Math.min(1, spent / budget)} color={budgetColor(pct)} style={{ height: 12, borderRadius: 6, marginTop: 10 }} />
          <Text style={{ color: c.textMuted, marginTop: 6 }}>
            {tx("Budget")} {formatInr(budget)} · {left != null && left >= 0 ? `${tx("Left")} ${formatInr(left)}` : `${tx("Over by")} ${formatInr(-(left ?? 0))}`}
          </Text>
          {pct != null && pct >= 80 && (
            <Text style={{ color: budgetColor(pct), fontWeight: "800", marginTop: 6 }}>
              {pct >= 100 ? `🔴 ${tx("Over budget. Check the costs below.")}` : `🟠 ${tx("Most of the budget is spent.")}`}
            </Text>
          )}
        </>
      ) : (
        <Text style={{ color: c.textMuted, marginTop: 6 }}>{tx("No budget set. Add one on the project to see how much is left.")}</Text>
      )}
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {!!projectId && <ConProjectNav projectId={projectId} current="ConCosts" />}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <OfflineNote show={fromPhone} />
        {projectId ? (
          !site ? (
            <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
          ) : (
            <>
              <SectionTitle icon="bank-outline" text={`💰 ${tx("Spent so far")}`} />
              <Budget budget={site.project.budget} spent={site.spent} pct={site.budgetPct} left={site.left} />
              {!!site.project.budget && site.budgetPct != null ? (
                <Text style={{ color: c.textMuted, marginTop: -6, marginBottom: 14 }}>
                  {tx("Work done")}: {site.project.progressPct}% · {tx("Money spent")}: {site.budgetPct}%
                  {site.budgetPct > site.project.progressPct + 10 ? ` · ⚠️ ${tx("spending is ahead of the work")}` : ""}
                </Text>
              ) : null}
              <Split d={site} />
              <Button mode="contained" icon="microsoft-excel" buttonColor={CON.green} onPress={() => void shareExcel()} style={{ borderRadius: 12, marginBottom: 14 }}>
                {tx("Excel")}
              </Button>

              <SectionTitle icon="calendar-month" text={`📅 ${tx("Month by month")}`} />
              <Card>
                {(() => {
                  const max = Math.max(1, ...site.months.map((m) => m.total));
                  return site.months.map((m) => (
                    <View key={m.month} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginVertical: 4 }}>
                      <Text style={{ color: c.textMuted, width: 36 }}>{monthLabel(m.month)}</Text>
                      <View style={{ flex: 1, flexDirection: "row", height: 14, borderRadius: 7, overflow: "hidden", backgroundColor: `${CON.steel}18` }}>
                        {PARTS.map((p) => <View key={p.key} style={{ width: `${(m[p.key] / max) * 100}%`, backgroundColor: p.color }} />)}
                      </View>
                      <Text style={{ color: c.text, fontWeight: "800", width: 86, textAlign: "right" }}>{formatInr(m.total)}</Text>
                    </View>
                  ));
                })()}
                <View style={[styles.wrap, { marginTop: 8 }]}>
                  {PARTS.map((p) => (
                    <View key={p.key} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: p.color }} />
                      <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx(p.label)}</Text>
                    </View>
                  ))}
                </View>
              </Card>

              {site.topMaterials.length > 0 && (
                <>
                  <SectionTitle icon="dump-truck" text={`🧱 ${tx("Materials bought")}`} color={CON.steel} />
                  <Card>
                    {site.topMaterials.map((m) => (
                      <View key={m.material} style={[styles.row, { borderColor: c.border }]}>
                        <Text style={{ color: c.text, flex: 1, fontWeight: "600" }}>{m.material}</Text>
                        <Text style={{ color: c.text, fontWeight: "800" }}>{formatInr(m.amount)}</Text>
                      </View>
                    ))}
                  </Card>
                </>
              )}
              {site.bySubcontractor.length > 0 && (
                <>
                  <SectionTitle icon="handshake-outline" text={`🤝 ${tx("Subcontractor bills")}`} color="#7c3aed" />
                  <Card>
                    {site.bySubcontractor.map((m) => (
                      <View key={m.name} style={[styles.row, { borderColor: c.border }]}>
                        <Text style={{ color: c.text, flex: 1, fontWeight: "600" }}>{m.name}</Text>
                        <Text style={{ color: c.text, fontWeight: "800" }}>{formatInr(m.amount)}</Text>
                      </View>
                    ))}
                  </Card>
                </>
              )}
              {site.byCategory.length > 0 && (
                <>
                  <SectionTitle icon="receipt" text={`🧾 ${tx("Other expenses")}`} color={CON.sky} />
                  <Card>
                    {site.byCategory.map((m) => (
                      <View key={m.category} style={[styles.row, { borderColor: c.border }]}>
                        <Text style={{ fontSize: 18 }}>{EXPENSE_EMOJI[m.category] ?? "🧾"}</Text>
                        <Text style={{ color: c.text, flex: 1, fontWeight: "600" }}>{tx(m.category)}</Text>
                        <Text style={{ color: c.text, fontWeight: "800" }}>{formatInr(m.amount)}</Text>
                      </View>
                    ))}
                  </Card>
                </>
              )}
              <Text style={{ color: c.textMuted, fontSize: 12 }}>
                {tx("Labour is the wages from attendance. Materials count only entries received with a rate.")}
              </Text>
            </>
          )
        ) : !all ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : all.sites.length === 0 ? (
          <Card><Empty icon="crane" title={tx("No projects yet")} /></Card>
        ) : (
          <>
            <View style={[styles.grid, { marginBottom: 14 }]}>
              <Stat icon="cash-minus" value={formatInr(all.totals.spent)} label={tx("Spent on all sites")} color={CON.red} />
              <Stat icon="bank-outline" value={formatInr(all.totals.budget)} label={tx("Total budget")} color={CON.steel} />
              <Stat icon="alert-circle-outline" value={all.totals.overBudget} label={tx("Sites over budget")} color={all.totals.overBudget ? CON.red : CON.green} />
            </View>
            <Split d={all.totals} />
            <Button mode="contained" icon="microsoft-excel" buttonColor={CON.green} onPress={() => void shareExcel()} style={{ borderRadius: 12, marginBottom: 14 }}>
              {tx("Excel")}
            </Button>
            <SectionTitle icon="crane" text={`🏗️ ${tx("Sites")}`} />
            {all.sites.map((s) => (
              <Pressable key={s.id} onPress={() => navigation.push("ConCosts", { projectId: s.id })} accessibilityRole="button" accessibilityLabel={s.name}>
                <Card>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ color: c.text, fontWeight: "800", flex: 1 }}>{s.name}</Text>
                    {s.budgetPct != null && <Pill text={`${s.budgetPct}%`} color={budgetColor(s.budgetPct)} />}
                  </View>
                  {s.budget ? (
                    <ProgressBar progress={Math.min(1, s.spent / s.budget)} color={budgetColor(s.budgetPct)} style={{ height: 8, borderRadius: 4, marginTop: 8 }} />
                  ) : null}
                  <Text style={{ color: c.textMuted, marginTop: 6, fontSize: 13 }}>
                    {tx("Spent")} {formatInr(s.spent)}{s.budget ? ` · ${tx("Budget")} ${formatInr(s.budget)}` : ""} · {tx("Work done")} {s.progressPct}%
                  </Text>
                </Card>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
