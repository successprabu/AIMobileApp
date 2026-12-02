import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, Snackbar, Text } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { dayKey, getLabourReport, getProjects, type ConProject, type LabourReport } from "../../api/construction";
import { formatInr } from "../../utils/formatCurrency";
import { sharePdfFromHtml } from "../../export/reportExport";
import { CON, Card, Empty, SectionTitle, Stat, styles } from "../../components/construction/ConUi";

type Period = "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth";
const PERIODS: { id: Period; label: string }[] = [
  { id: "thisWeek", label: "This week" },
  { id: "lastWeek", label: "Last week" },
  { id: "thisMonth", label: "This month" },
  { id: "lastMonth", label: "Last month" },
];

/** Monday-to-Sunday weeks and calendar months, as yyyy-mm-dd. */
function range(p: Period): { from: string; to: string } {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (p === "thisMonth") return { from: dayKey(new Date(d.getFullYear(), d.getMonth(), 1)), to: dayKey(d) };
  if (p === "lastMonth") return { from: dayKey(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: dayKey(new Date(d.getFullYear(), d.getMonth(), 0)) };
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (p === "thisWeek") return { from: dayKey(monday), to: dayKey(d) };
  const lastMon = new Date(monday);
  lastMon.setDate(monday.getDate() - 7);
  const lastSun = new Date(monday);
  lastSun.setDate(monday.getDate() - 1);
  return { from: dayKey(lastMon), to: dayKey(lastSun) };
}

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const ENTITY: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (ch) => ENTITY[ch] ?? ch);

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

  useLayoutEffect(() => navigation.setOptions({ title: `💰 ${tx("Wages")}` }), [navigation, tx]);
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
        <td>${w.present}</td><td>${w.halfDays}</td><td>${w.days}</td><td>${w.otHours}</td><td style="text-align:right">${esc(formatInr(w.wages))}</td></tr>`)
      .join("");
    const groups = data.groups.map((g) => `<tr><td>${esc(g.group)}</td><td>${g.workers}</td><td>${g.days}</td><td style="text-align:right">${esc(formatInr(g.wages))}</td></tr>`).join("");
    const html = `<html><head><meta charset="utf-8"><style>
      body{font-family:sans-serif;padding:24px;color:#1b2340} h1{color:#c2410c;margin:0} .sub{color:#55607e;margin:4px 0 16px}
      table{width:100%;border-collapse:collapse;margin:10px 0 20px} th,td{border-bottom:1px solid #e5e7eb;padding:6px;text-align:left;font-size:12px}
      th{background:#fff7ed} .tot{font-size:16px;font-weight:bold} small{color:#64748b}</style></head><body>
      <h1>Labour &amp; wages</h1><div class="sub">${esc(siteName)} · ${fmt(data.from)} – ${fmt(data.to)}</div>
      <div class="tot">Total wages: ${esc(formatInr(data.totals.wages))} · ${data.totals.workers} workers · ${data.totals.days} man-days · OT ${data.totals.otHours} h</div>
      <h3>By team</h3><table><tr><th>Team</th><th>Workers</th><th>Man-days</th><th>Wages</th></tr>${groups}</table>
      <h3>By worker</h3><table><tr><th>Worker</th><th>Present</th><th>Half</th><th>Days</th><th>OT h</th><th>Wages</th></tr>${rows}</table>
      <p><small>Made with MySuccess Construction · Half day counts as 0.5</small></p></body></html>`;
    try {
      await sharePdfFromHtml(html, "Labour and wages");
    } catch {
      setMessage(tx("The PDF could not be made."));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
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
            </View>

            <Button mode="contained" icon="file-pdf-box" buttonColor={CON.accent} onPress={() => void share()} style={{ borderRadius: 12, marginBottom: 14 }}>
              {tx("Share as PDF")}
            </Button>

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
                  </View>
                  <Text style={{ color: c.text, fontWeight: "900" }}>{formatInr(w.wages)}</Text>
                </View>
              ))}
            </Card>
          </>
        )}
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
