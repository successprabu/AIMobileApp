import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, Share, View } from "react-native";
import { Button, Chip, Snackbar, Text } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { getPeriodReport, type PeriodReport } from "../../api/construction";
import { esc, PERIODS, periodRange, shortDay, type Period } from "../../construction/periods";
import { formatInr } from "../../utils/formatCurrency";
import { sharePdfFromHtml } from "../../export/reportExport";
import { CON, Card, Empty, SectionTitle, Stat, styles } from "../../components/construction/ConUi";
import { fmtQty } from "./ConProjectScreen";
import ConProjectNav from "../../components/construction/ConProjectNav";

/** 📊 The project's week or month on one page, to share with the owner or the client (PDF or WhatsApp). */
export default function ConPeriodReportScreen({ navigation, route }: MainStackProps<"ConPeriodReport">) {
  const { projectId } = route.params;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [period, setPeriod] = useState<Period>("thisWeek");
  const [data, setData] = useState<PeriodReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const { from, to } = useMemo(() => periodRange(period), [period]);

  useLayoutEffect(() => navigation.setOptions({ title: `📊 ${tx("Project report")}` }), [navigation, tx]);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await getPeriodReport(projectId, from, to);
    setLoading(false);
    setRefreshing(false);
    if (r.ok && r.data) setData(r.data);
    else {
      setData(null);
      setMessage(tx(r.message));
    }
  }, [projectId, from, to, tx]);
  useEffect(() => {
    void load();
  }, [load]);

  const t = data?.totals;
  const progress = data ? `${data.progressFrom ?? data.progressTo}% → ${data.progressTo}%` : "";

  const asText = () => {
    if (!data || !t) return "";
    return [
      `📊 *${data.project.name}* · ${shortDay(data.from)} – ${shortDay(data.to)}`,
      `📈 Progress: ${progress}`,
      `👷 ${t.manDays} man-days over ${t.workDays} days${data.isAdmin && t.labour ? ` · labour ${formatInr(t.labour)}` : ""}`,
      data.materials.length ? `\n🚚 *Materials*\n${data.materials.map((m) => `• ${m.name}: in ${fmtQty(m.received)}, used ${fmtQty(m.used)} ${m.unit}`).join("\n")}` : "",
      data.done.length ? `\n✅ *Done*\n${data.done.map((d) => `• ${d.title}`).join("\n")}` : "",
      data.openIssues.length ? `\n⚠️ *Open issues*\n${data.openIssues.map((i) => `• ${i.title}${i.causesDelay ? " (delay)" : ""}`).join("\n")}` : "",
      `\n📸 ${t.photos} photos · 📒 ${t.reports} daily reports`,
    ].filter(Boolean).join("\n");
  };

  const sharePdf = async () => {
    if (!data || !t) return;
    const days = data.days.map((d) => `<tr><td>${shortDay(d.date)}</td><td>${d.present + d.half}</td>${data.isAdmin ? `<td style="text-align:right">${esc(formatInr(d.wages))}</td>` : ""}</tr>`).join("");
    const mats = data.materials.map((m) => `<tr><td>${esc(m.name)}</td><td>${fmtQty(m.received)}</td><td>${fmtQty(m.used)}</td><td>${fmtQty(m.wasted)}</td><td>${esc(m.unit)}</td></tr>`).join("");
    const reps = data.reports.map((r) => `<div class="rep"><b>${shortDay(r.reportDate)}</b>${r.weather ? ` · ${esc(r.weather)}` : ""}<br>${esc(r.workDone ?? "").replace(/\n/g, "<br>")}${r.delays ? `<div class="delay">⚠ ${esc(r.delays)}</div>` : ""}</div>`).join("");
    const done = data.done.map((d) => `<li>${esc(d.title)}</li>`).join("");
    const issues = data.openIssues.map((i) => `<li>${esc(i.title)}${i.causesDelay ? " <b>(delay)</b>" : ""}</li>`).join("");
    const html = `<html><head><meta charset="utf-8"><style>
      body{font-family:sans-serif;padding:26px;color:#1b2340;font-size:12px} h1{color:#c2410c;margin:0;font-size:20px} h3{margin:18px 0 6px;color:#7c2d12}
      .sub{color:#55607e;margin:4px 0 12px} .kpis{display:flex;gap:8px;flex-wrap:wrap} .kpi{border:1px solid #fed7aa;background:#fff7ed;border-radius:10px;padding:8px 10px}
      .kpi b{display:block;font-size:16px} table{width:100%;border-collapse:collapse} th,td{border-bottom:1px solid #e5e7eb;padding:5px;text-align:left}
      th{background:#fff7ed} .rep{border-left:3px solid #fb923c;padding:4px 8px;margin:6px 0} .delay{color:#b91c1c;margin-top:3px} small{color:#64748b}</style></head><body>
      <h1>${esc(data.project.name)}</h1>
      <div class="sub">${esc([data.project.address, data.project.city].filter(Boolean).join(", "))}${data.project.clientName ? ` · Client: ${esc(data.project.clientName)}` : ""}<br>
      Report for ${shortDay(data.from)} – ${shortDay(data.to)}</div>
      <div class="kpis"><div class="kpi"><b>${progress}</b>Progress</div><div class="kpi"><b>${t.manDays}</b>Man-days</div>
      ${data.isAdmin ? `<div class="kpi"><b>${esc(formatInr(t.labour))}</b>Labour</div>` : ""}<div class="kpi"><b>${t.tasksDone}</b>Tasks done</div>
      <div class="kpi"><b>${t.openIssues}</b>Open issues</div><div class="kpi"><b>${t.photos}</b>Photos</div></div>
      <h3>Workers per day</h3><table><tr><th>Day</th><th>Workers</th>${data.isAdmin ? "<th>Labour</th>" : ""}</tr>${days}</table>
      ${mats ? `<h3>Materials</h3><table><tr><th>Material</th><th>Received</th><th>Used</th><th>Wasted</th><th>Unit</th></tr>${mats}</table>` : ""}
      ${reps ? `<h3>Daily reports</h3>${reps}` : ""}
      ${done ? `<h3>Finished</h3><ul>${done}</ul>` : ""}
      ${issues ? `<h3>Open issues</h3><ul>${issues}</ul>` : ""}
      <p><small>Made with MySuccess Construction</small></p></body></html>`;
    try {
      await sharePdfFromHtml(html, `${data.project.name} report`);
    } catch {
      setMessage(tx("The PDF could not be made."));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ConProjectNav projectId={projectId} current="ConPeriodReport" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <View style={[styles.wrap, { marginBottom: 8 }]}>
          {PERIODS.map((p) => <Chip key={p.id} selected={period === p.id} onPress={() => setPeriod(p.id)}>{tx(p.label)}</Chip>)}
        </View>
        <Text style={{ color: c.textMuted, marginBottom: 10 }}>📅 {shortDay(from)} – {shortDay(to)}</Text>

        {loading && !data ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : !data || !t ? (
          <Card><Empty icon="file-chart-outline" title={tx("No report")} /></Card>
        ) : (
          <>
            <View style={[styles.grid, { marginBottom: 12 }]}>
              <Stat icon="trending-up" value={progress} label={tx("Progress")} />
              <Stat icon="account-hard-hat" value={t.manDays} label={tx("Man-days")} color={CON.sky} />
              {data.isAdmin && <Stat icon="cash" value={formatInr(t.labour)} label={tx("Labour")} color={CON.green} />}
              <Stat icon="check-all" value={t.tasksDone + t.issuesResolved} label={tx("Done")} color={CON.green} />
              <Stat icon="alert-octagon-outline" value={t.openIssues} label={tx("Open issues")} color={t.openIssues ? CON.red : CON.green} />
              <Stat icon="camera-outline" value={t.photos} label={tx("Photos")} color="#db2777" />
            </View>

            <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
              <Button mode="contained" icon="file-pdf-box" buttonColor={CON.accent} onPress={() => void sharePdf()} style={{ flex: 1, borderRadius: 12 }}>{tx("PDF")}</Button>
              <Button mode="contained" icon="whatsapp" buttonColor={CON.green} onPress={() => void Share.share({ message: asText() })} style={{ flex: 1, borderRadius: 12 }}>
                {tx("WhatsApp")}
              </Button>
            </View>

            <SectionTitle icon="account-group-outline" text={`👷 ${tx("Workers per day")}`} />
            <Card>
              {data.days.length === 0 ? <Text style={{ color: c.textMuted }}>{tx("No attendance in these days")}</Text> : data.days.map((d) => (
                <View key={d.date} style={[styles.row, { borderColor: c.border }]}>
                  <Text style={{ color: c.text, flex: 1 }}>{new Date(d.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</Text>
                  <Text style={{ color: c.text, fontWeight: "800" }}>{d.present + d.half} 👷</Text>
                  {data.isAdmin && <Text style={{ color: c.textMuted, width: 90, textAlign: "right" }}>{formatInr(d.wages)}</Text>}
                </View>
              ))}
            </Card>

            {data.materials.length > 0 && (
              <>
                <SectionTitle icon="dump-truck" text={`🚚 ${tx("Materials")}`} color={CON.steel} />
                <Card>
                  {data.materials.map((m) => (
                    <View key={m.name} style={[styles.row, { borderColor: c.border }]}>
                      <Text style={{ color: c.text, flex: 1, fontWeight: "700" }}>{m.name}</Text>
                      <Text style={{ color: c.textMuted, fontSize: 12 }}>
                        {tx("In")} {fmtQty(m.received)} · {tx("Used")} {fmtQty(m.used)}{m.wasted ? ` · ${tx("Wasted")} ${fmtQty(m.wasted)}` : ""} {m.unit}
                      </Text>
                    </View>
                  ))}
                </Card>
              </>
            )}

            {data.done.length > 0 && (
              <>
                <SectionTitle icon="check-all" text={`✅ ${tx("Finished")}`} color={CON.green} />
                <Card>{data.done.map((d, i) => <Text key={i} style={{ color: c.text, paddingVertical: 3 }}>• {d.title}</Text>)}</Card>
              </>
            )}
            {data.openIssues.length > 0 && (
              <>
                <SectionTitle icon="alert-octagon-outline" text={`⚠️ ${tx("Open issues")}`} color={CON.red} />
                <Card>{data.openIssues.map((d, i) => <Text key={i} style={{ color: d.causesDelay ? CON.red : c.text, paddingVertical: 3 }}>• {d.title}{d.causesDelay ? ` ⏱️` : ""}</Text>)}</Card>
              </>
            )}
            {data.reports.length > 0 && (
              <>
                <SectionTitle icon="notebook-outline" text={`📒 ${tx("Daily reports")}`} color={CON.sky} />
                <Card>
                  {data.reports.map((r) => (
                    <View key={r.reportDate} style={{ borderLeftWidth: 3, borderLeftColor: CON.accent, paddingLeft: 8, marginVertical: 6 }}>
                      <Text style={{ color: c.text, fontWeight: "800" }}>{shortDay(r.reportDate)}{r.weather ? ` · ${tx(r.weather)}` : ""}</Text>
                      {!!r.workDone && <Text style={{ color: c.text }} numberOfLines={4}>{r.workDone}</Text>}
                      {!!r.delays && <Text style={{ color: CON.red, fontSize: 13 }}>⚠ {r.delays}</Text>}
                    </View>
                  ))}
                </Card>
              </>
            )}
          </>
        )}
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
