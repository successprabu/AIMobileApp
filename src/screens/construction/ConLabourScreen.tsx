import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, Snackbar, Text, TextInput } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import {
  dayKey, deletePayment, getLabourReport, getPayments, getProjects, newRef,
  type ConPayment, type ConProject, type LabourReport, type LabourWorker,
} from "../../api/construction";
import { saveCon } from "../../construction/conQueue";
import { esc, PERIODS, periodRange as range, type Period } from "../../construction/periods";
import { shareWorkbook } from "../../export/reportExport";
import Sheet from "../../components/ui/Sheet";
import { Notice } from "../../components/ui/AuthUi";
import { useCheer } from "../../components/construction/Cheer";
import { formatInr } from "../../utils/formatCurrency";
import { sharePdfFromHtml } from "../../export/reportExport";
import { CON, Card, Empty, SectionTitle, Stat, styles } from "../../components/construction/ConUi";
import ConProjectNav from "../../components/construction/ConProjectNav";

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });


/** 💰 Admin: days, overtime and wages per worker for a week or month, to pay workers and subcontractors. */
export default function ConLabourScreen({ navigation, route }: MainStackProps<"ConLabour">) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [period, setPeriod] = useState<Period>("thisWeek");
  const [projectId, setProjectId] = useState<number | undefined>(route.params?.projectId);
  const [projects, setProjects] = useState<ConProject[]>([]);
  const [data, setData] = useState<LabourReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const { cheer, cheerNode } = useCheer();
  /** Paying one worker: wages or an advance, with their recent payments. */
  const [pay, setPay] = useState<{ w: LabourWorker; kind: "Wage" | "Advance"; amount: string; method: string; note: string } | null>(null);
  const [history, setHistory] = useState<ConPayment[] | null>(null);
  const [payError, setPayError] = useState("");
  const [paying, setPaying] = useState(false);

  useLayoutEffect(() => navigation.setOptions({ title: `💰 ${tx("Wages")}` }), [navigation, tx]);

  const openPay = (w: LabourWorker) => {
    setPayError("");
    setHistory(null);
    setPay({ w, kind: "Wage", amount: w.balance > 0 ? String(Math.round(w.balance)) : "", method: "Cash", note: "" });
    void getPayments({ workerId: w.workerId }).then((r) => setHistory(r.ok ? r.data?.items.slice(0, 6) ?? [] : []));
  };

  const savePay = async () => {
    if (!pay) return;
    const amount = Number(pay.amount);
    if (!(amount > 0)) return setPayError(tx("Enter the amount."));
    setPaying(true);
    const r = await saveCon("payment", {
      clientRef: newRef(), workerId: pay.w.workerId, projectId, payDate: dayKey(), kind: pay.kind, amount, method: pay.method, note: pay.note || undefined,
    }, `${pay.kind === "Advance" ? "💸" : "💰"} ${pay.w.name}: ${formatInr(amount)}`);
    setPaying(false);
    if (!r.ok) return setPayError(tx(r.message));
    setPay(null);
    cheer(pay.kind === "Advance" ? "💸" : "💰", `${formatInr(amount)} · ${pay.w.name}`,
      r.queued ? `⏳ ${tx("sends when there is network")}` : tx(pay.kind === "Advance" ? "Advance noted" : "Payment noted"), CON.green);
    void load();
  };

  const removePay = (p: ConPayment) =>
    Alert.alert(tx("Remove this payment?"), `${p.worker}: ${formatInr(p.amount)}`, [
      { text: tx("Cancel"), style: "cancel" },
      {
        text: tx("Remove"), style: "destructive",
        onPress: async () => {
          const r = await deletePayment(p.id);
          setPayError(r.ok ? "" : tx(r.message));
          if (r.ok) {
            setHistory((h) => (h ?? []).filter((x) => x.id !== p.id));
            void load();
          }
        },
      },
    ]);
  useEffect(() => {
    void getProjects().then((r) => setProjects((r.data?.projects ?? []).filter((p) => p.isActive)));
  }, []);

  const { from, to } = useMemo(() => range(period), [period]);
  const load = useCallback(async () => {
    setLoading(true);
    const r = await getLabourReport(from, to, projectId);
    setLoading(false);
    setRefreshing(false);
    if (r.ok && r.data) setData(r.data);
    else {
      setData(null);
      setMessage(tx(r.message));
    }
  }, [from, to, projectId, tx]);
  useEffect(() => {
    void load();
  }, [load]);

  const siteName = projectId ? projects.find((p) => p.id === projectId)?.name ?? "" : tx("All sites");

  const share = async () => {
    if (!data) return;
    const rows = data.workers
      .map((w) => `<tr><td>${esc(w.name)}<br><small>${esc(w.workerType === "Subcontractor" ? w.subcontractor ?? "Subcontractor" : w.trade ?? "")}</small></td>
        <td>${w.present}</td><td>${w.halfDays}</td><td>${w.days}</td><td>${w.otHours}</td><td style="text-align:right">${esc(formatInr(w.wages))}</td>
        <td style="text-align:right">${esc(formatInr(w.paid))}</td><td style="text-align:right">${esc(formatInr(Math.max(0, w.balance)))}</td></tr>`)
      .join("");
    const groups = data.groups.map((g) => `<tr><td>${esc(g.group)}</td><td>${g.workers}</td><td>${g.days}</td><td style="text-align:right">${esc(formatInr(g.wages))}</td></tr>`).join("");
    const html = `<html><head><meta charset="utf-8"><style>
      body{font-family:sans-serif;padding:24px;color:#1b2340} h1{color:#c2410c;margin:0} .sub{color:#55607e;margin:4px 0 16px}
      table{width:100%;border-collapse:collapse;margin:10px 0 20px} th,td{border-bottom:1px solid #e5e7eb;padding:6px;text-align:left;font-size:12px}
      th{background:#fff7ed} .tot{font-size:16px;font-weight:bold} small{color:#64748b}</style></head><body>
      <h1>Labour &amp; wages</h1><div class="sub">${esc(siteName)} · ${fmt(data.from)} – ${fmt(data.to)}</div>
      <div class="tot">Total wages: ${esc(formatInr(data.totals.wages))} · ${data.totals.workers} workers · ${data.totals.days} man-days · OT ${data.totals.otHours} h</div>
      <h3>By team</h3><table><tr><th>Team</th><th>Workers</th><th>Man-days</th><th>Wages</th></tr>${groups}</table>
      <h3>By worker</h3><table><tr><th>Worker</th><th>Present</th><th>Half</th><th>Days</th><th>OT h</th><th>Wages</th><th>Paid</th><th>To pay</th></tr>${rows}</table>
      <p><small>Made with MySuccess Construction · Half day counts as 0.5</small></p></body></html>`;
    try {
      await sharePdfFromHtml(html, "Labour and wages");
    } catch {
      setMessage(tx("The PDF could not be made."));
    }
  };

  /** Wages as an Excel file: one row per worker, one per team and one per day. */
  const shareExcel = async () => {
    if (!data) return;
    try {
      await shareWorkbook(
        [
          {
            name: "Workers",
            rows: data.workers.map((w) => ({
              Worker: w.name, Team: w.workerType === "Subcontractor" ? w.subcontractor ?? "Subcontractor" : "Own", Trade: w.trade ?? "",
              Present: w.present, "Half days": w.halfDays, Absent: w.absent, Days: w.days, "OT hours": w.otHours,
              Wages: w.wages, "Paid (these days)": w.paid, "To pay (all time)": Math.max(0, w.balance),
            })),
          },
          { name: "Teams", rows: data.groups.map((g) => ({ Team: g.group, Workers: g.workers, "Man-days": g.days, Wages: g.wages })) },
          { name: "Days", rows: data.byDay.map((d) => ({ Date: d.date.slice(0, 10), Workers: d.workers, Wages: d.wages })) },
        ],
        `Wages_${from}_${to}.xlsx`
      );
    } catch {
      setMessage(tx("The file could not be made."));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {!!route.params?.projectId && <ConProjectNav projectId={route.params.projectId} current="ConLabour" />}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <View style={[styles.wrap, { marginBottom: 8 }]}>
          {PERIODS.map((p) => <Chip key={p.id} selected={period === p.id} onPress={() => setPeriod(p.id)}>{tx(p.label)}</Chip>)}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
          <Chip icon="home-city-outline" selected={!projectId} onPress={() => setProjectId(undefined)}>{tx("All sites")}</Chip>
          {projects.map((p) => <Chip key={p.id} icon="crane" selected={projectId === p.id} onPress={() => setProjectId(p.id)}>{p.name}</Chip>)}
        </ScrollView>
        <Text style={{ color: c.textMuted, marginBottom: 10 }}>📅 {fmt(from)} – {fmt(to)}</Text>

        {loading && !data ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : !data || data.workers.length === 0 ? (
          <Card><Empty icon="calendar-blank-outline" title={`🗓️ ${tx("No attendance in these days")}`} text={tx("Mark attendance on site and the wages add up here.")} /></Card>
        ) : (
          <>
            <View style={[styles.grid, { marginBottom: 14 }]}>
              <Stat icon="cash-multiple" value={formatInr(data.totals.wages)} label={tx("Total wages")} color={CON.green} />
              <Stat icon="account-hard-hat" value={data.totals.workers} label={tx("Workers")} />
              <Stat icon="calendar-check" value={data.totals.days} label={tx("Man-days")} color={CON.sky} />
              <Stat icon="clock-plus-outline" value={`${data.totals.otHours}h`} label={tx("Overtime")} color={CON.amber} />
              <Stat icon="hand-coin-outline" value={formatInr(data.totals.paid)} label={tx("Paid in these days")} color={CON.sky} />
              <Stat icon="cash-clock" value={formatInr(Math.max(0, data.totals.balance))} label={tx("Still to pay (all time)")} color={data.totals.balance > 0 ? CON.red : CON.green} />
            </View>

            <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
              <Button mode="contained" icon="file-pdf-box" buttonColor={CON.accent} onPress={() => void share()} style={{ flex: 1, borderRadius: 12 }}>
                {tx("PDF")}
              </Button>
              <Button mode="contained" icon="microsoft-excel" buttonColor={CON.green} onPress={() => void shareExcel()} style={{ flex: 1, borderRadius: 12 }}>
                {tx("Excel")}
              </Button>
            </View>

            <SectionTitle icon="account-group-outline" text={`👷 ${tx("By team")}`} />
            <Card>
              {data.groups.map((g) => (
                <View key={g.group} style={[styles.row, { borderColor: c.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{tx(g.group)}</Text>
                    <Text style={{ color: c.textMuted, fontSize: 12 }}>{g.workers} {tx("workers")} · {g.days} {tx("man-days")}</Text>
                  </View>
                  <Text style={{ color: c.text, fontWeight: "900" }}>{formatInr(g.wages)}</Text>
                </View>
              ))}
            </Card>

            <SectionTitle icon="account-hard-hat" text={`🧾 ${tx("By worker")}`} />
            <Card>
              {data.workers.map((w) => (
                <View key={w.workerId} style={[styles.row, { borderColor: c.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{w.name}</Text>
                    <Text style={{ color: c.textMuted, fontSize: 12 }}>
                      {w.days} {tx("days")}{w.halfDays ? ` (${w.halfDays} ${tx("half")})` : ""}{w.otHours ? ` · OT ${w.otHours}h` : ""}
                      {w.trade ? ` · ${tx(w.trade)}` : ""}
                    </Text>
                    <Text style={{ color: w.balance > 0 ? CON.red : CON.green, fontSize: 12, fontWeight: "700" }}>
                      {w.balance > 0 ? `${tx("To pay")} ${formatInr(w.balance)}` : w.balance < 0 ? `${tx("Paid ahead")} ${formatInr(-w.balance)}` : `✅ ${tx("All paid")}`}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ color: c.text, fontWeight: "900" }}>{formatInr(w.wages)}</Text>
                    <Button compact mode="contained-tonal" icon="cash" onPress={() => openPay(w)}>{tx("Pay")}</Button>
                  </View>
                </View>
              ))}
            </Card>
          </>
        )}
      </ScrollView>
      <Sheet visible={!!pay} title={pay ? `💰 ${pay.w.name}` : ""} onClose={() => !paying && setPay(null)}>
        {pay && (
          <View style={{ gap: 12 }}>
            {!!payError && <Notice kind="error" text={payError} />}
            <Text style={{ color: pay.w.balance > 0 ? CON.red : CON.green, fontWeight: "800" }}>
              {pay.w.balance > 0 ? `${tx("To pay")} ${formatInr(pay.w.balance)}` : `✅ ${tx("All paid")}`}
            </Text>
            <View style={styles.wrap}>
              <Chip icon="cash" selected={pay.kind === "Wage"} onPress={() => setPay({ ...pay, kind: "Wage" })}>{tx("Wages paid")}</Chip>
              <Chip icon="cash-fast" selected={pay.kind === "Advance"} onPress={() => setPay({ ...pay, kind: "Advance" })}>{tx("Advance")}</Chip>
            </View>
            <TextInput mode="outlined" label={tx("Amount ₹")} keyboardType="numeric" value={pay.amount}
              onChangeText={(v) => setPay({ ...pay, amount: v.replace(/[^0-9.]/g, "") })} />
            <View style={styles.wrap}>
              {["Cash", "UPI", "Bank"].map((m) => <Chip key={m} compact selected={pay.method === m} onPress={() => setPay({ ...pay, method: m })}>{tx(m)}</Chip>)}
            </View>
            <TextInput mode="outlined" label={tx("Note (optional)")} value={pay.note} maxLength={200} onChangeText={(v) => setPay({ ...pay, note: v })} />
            <Button mode="contained" buttonColor={CON.green} onPress={() => void savePay()} loading={paying} disabled={paying} contentStyle={{ height: 48 }} style={{ borderRadius: 12 }}>
              {tx("Save payment")}
            </Button>
            <Text style={{ color: c.textMuted, marginTop: 4 }}>🧾 {tx("Recent payments")}</Text>
            {history === null ? (
              <ActivityIndicator color={CON.accent} />
            ) : history.length === 0 ? (
              <Text style={{ color: c.textMuted }}>{tx("No payments yet.")}</Text>
            ) : (
              history.map((h) => (
                <View key={h.id} style={[styles.row, { borderColor: c.border }]}>
                  <Text style={{ fontSize: 18 }}>{h.kind === "Advance" ? "💸" : "💰"}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{formatInr(h.amount)} · {tx(h.kind === "Advance" ? "Advance" : "Wages paid")}</Text>
                    <Text style={{ color: c.textMuted, fontSize: 12 }}>{fmt(h.payDate)}{h.method ? ` · ${h.method}` : ""}{h.note ? ` · ${h.note}` : ""}</Text>
                  </View>
                  <Button compact textColor={CON.red} onPress={() => removePay(h)}>{tx("Remove")}</Button>
                </View>
              ))
            )}
          </View>
        )}
      </Sheet>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
      {cheerNode}
    </View>
  );
}
