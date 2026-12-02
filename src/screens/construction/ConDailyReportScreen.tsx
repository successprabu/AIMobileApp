import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, IconButton, Snackbar, Text, TextInput } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { useVoiceInput } from "../../hooks/useVoiceInput";
import VoiceTextField from "../../components/VoiceTextField";
import { approveDailyReport, dayKey, getDailyReport, type DailyReportDay } from "../../api/construction";
import { pendingCon, saveCon } from "../../construction/conQueue";
import { formatInr } from "../../utils/formatCurrency";
import { CON, Card, DayBar, OfflineNote, Pill, reportColor, SectionTitle, SyncStrip, styles } from "../../components/construction/ConUi";
import { fmtQty } from "./ConProjectScreen";
import ConPhotos from "../../components/construction/ConPhotos";
import { useCheer } from "../../components/construction/Cheer";
import { sharePdfFromHtml } from "../../export/reportExport";
import { Share } from "react-native";
import ConProjectNav from "../../components/construction/ConProjectNav";

type Fields = { weather: string; workDone: string; plannedTomorrow: string; delays: string; notes: string; progressPct: number | null };
const EMPTY: Fields = { weather: "", workDone: "", plannedTomorrow: "", delays: "", notes: "", progressPct: null };
const WEATHER = ["Sunny", "Cloudy", "Light rain", "Heavy rain", "Very hot"];

/** End of day: the site diary. The app fills in what it already knows (workers, materials, tasks); speak or type the rest. */
export default function ConDailyReportScreen({ navigation, route }: MainStackProps<"ConDailyReport">) {
  const { projectId } = route.params;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const isAdmin = user?.userType === "CU";
  const [date, setDate] = useState(route.params.date ?? dayKey());
  const [day, setDay] = useState<DailyReportDay | null>(null);
  const [f, setF] = useState<Fields>(EMPTY);
  const [waiting, setWaiting] = useState(false);
  const [fromPhone, setFromPhone] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState<"" | "draft" | "submit" | "approve" | "back">("");
  const [message, setMessage] = useState("");
  const voiceBase = useRef("");
  const { cheer, cheerNode } = useCheer();

  useLayoutEffect(() => navigation.setOptions({ title: tx("Daily report") }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await getDailyReport(projectId, date);
    setRefreshing(false);
    if (!r.ok || !r.data) {
      setMessage(tx(r.message));
      return;
    }
    setDay(r.data);
    setFromPhone(!!r.fromPhone);
    // A report saved on this phone and not sent yet wins over the server copy.
    const mine = (await pendingCon()).filter((p) => p.op === "report" && p.data.projectId === projectId && p.data.reportDate === date).pop();
    type Src = { weather?: string | null; workDone?: string | null; plannedTomorrow?: string | null; delays?: string | null; notes?: string | null; progressPct?: number | null };
    const src: Src = (mine?.data as Src | undefined) ?? r.data.report ?? {};
    setF({
      weather: src.weather ?? "", workDone: src.workDone ?? "", plannedTomorrow: src.plannedTomorrow ?? "", delays: src.delays ?? "",
      notes: src.notes ?? "", progressPct: src.progressPct ?? r.data.project.progressPct ?? null,
    });
    setWaiting(!!mine);
    setDirty(false);
  }, [date, projectId, tx]);

  useEffect(() => {
    void load();
  }, [load]);

  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };

  const onSpeech = useCallback((field: string, text: string) => {
    const k = field as keyof Fields;
    setF((x) => ({ ...x, [k]: `${voiceBase.current}${voiceBase.current ? " " : ""}${text}` }));
    setDirty(true);
  }, []);
  const { recordingField, toggleRecording } = useVoiceInput(onSpeech);
  const toggleVoice = (field: string) => {
    voiceBase.current = String(f[field as keyof Fields] ?? "").trim();
    void toggleRecording(field).then((ok) => {
      if (ok === "unsupported" || ok === false) setMessage(tx("Voice typing is not available on this phone."));
    });
  };

  /** Writes what the app knows about the day into "work done", for the supervisor to edit. */
  const fillFromDay = () => {
    if (!day) return;
    const d = day.day;
    const lines: string[] = [];
    if (d.present + d.halfDay > 0)
      lines.push(`${tx("Workers")}: ${d.present + d.halfDay} (${d.byTrade.map((b) => `${tx(b.trade)} ${b.count}`).join(", ")})`);
    if (d.materials.length) lines.push(`${tx("Materials")}: ${d.materials.map((m) => `${tx(m.kind)} ${m.name} ${fmtQty(m.quantity)} ${m.unit}`).join("; ")}`);
    if (d.tasksDone.length) lines.push(`${tx("Completed")}: ${d.tasksDone.join("; ")}`);
    if (d.issuesResolved.length) lines.push(`${tx("Issues resolved")}: ${d.issuesResolved.join("; ")}`);
    set("workDone", [f.workDone.trim(), ...lines].filter(Boolean).join("\n"));
    if (d.issuesRaised.length && !f.delays.trim())
      set("delays", d.issuesRaised.map((i) => `${i.title}${i.causesDelay ? ` (${tx("delay")})` : ""}`).join("\n"));
  };

  const save = async (submit: boolean) => {
    if (submit && f.workDone.trim().length < 3) return setMessage(tx("Write the work done today before sending the report."));
    setSaving(submit ? "submit" : "draft");
    const label = `${tx("Daily report")} ${new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}${submit ? ` · ${tx("send")}` : ""}`;
    const r = await saveCon("report", { projectId, reportDate: date, ...f, submit }, label, projectId);
    setSaving("");
    if (!r.ok) return setMessage(tx(r.message));
    setDirty(false);
    if (submit) cheer("📒", tx("Report sent! Great work today 🙌"), r.queued ? `⏳ ${tx("sends when there is network")}` : tx("Your admin can see it now."));
    else setMessage(`💾 ${tx(r.queued ? "Saved on this phone." : "Draft saved.")}`);
    if (r.queued) setWaiting(true);
    else void load();
  };

  /** The report as plain text, for WhatsApp. */
  const asText = () => {
    if (!day) return "";
    const d = day.day;
    const when = new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    return [
      `🏗️ *${day.project.name}* · ${when}`,
      f.weather ? `🌦️ ${f.weather}` : "",
      `👷 Workers: ${d.present + d.halfDay}${d.byTrade.length ? ` (${d.byTrade.map((b) => `${b.trade} ${b.count}`).join(", ")})` : ""}`,
      f.workDone ? `\n✅ *Work done*\n${f.workDone}` : "",
      d.materials.length ? `\n🚚 *Materials*\n${d.materials.map((m) => `• ${m.kind}: ${m.name} ${fmtQty(m.quantity)} ${m.unit}`).join("\n")}` : "",
      f.delays ? `\n⚠️ *Delays / problems*\n${f.delays}` : "",
      f.plannedTomorrow ? `\n📅 *Tomorrow*\n${f.plannedTomorrow}` : "",
      f.notes ? `\n📝 ${f.notes}` : "",
      f.progressPct != null ? `\n📈 Progress: ${f.progressPct}%` : "",
    ].filter(Boolean).join("\n");
  };

  const shareText = () => void Share.share({ message: asText() });

  const sharePdf = async () => {
    if (!day) return;
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const body = esc(asText()).replace(/\*(.+?)\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
    const html = `<html><head><meta charset="utf-8"><style>body{font-family:sans-serif;padding:28px;color:#1b2340;font-size:14px;line-height:1.6}
      h1{color:#c2410c;font-size:20px;margin:0 0 8px}.foot{color:#64748b;font-size:11px;margin-top:24px}</style></head>
      <body><h1>Daily site report</h1>${body}<div class="foot">Status: ${esc(day.report?.status ?? "Draft")} · Made with MySuccess Construction</div></body></html>`;
    try {
      await sharePdfFromHtml(html, "Daily site report");
    } catch {
      setMessage(tx("The PDF could not be made."));
    }
  };

  const decide = async (approve: boolean) => {
    if (!day?.report) return;
    setSaving(approve ? "approve" : "back");
    const r = await approveDailyReport(day.report.id, approve);
    setSaving("");
    setMessage(tx(r.message));
    if (r.ok) {
      if (approve) cheer("🏆", tx("Report approved"), tx("Thanks for keeping the site on track!"), CON.green);
      void load();
    }
  };

  const status = day?.report?.status;
  const locked = status === "Approved" && !isAdmin;
  const d = day?.day;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ConProjectNav projectId={projectId} current="ConDailyReport" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <DayBar date={date} onChange={(x) => (dirty ? setMessage(tx("Save first, then change the day.")) : setDate(x))} />
        <SyncStrip onSent={dirty ? undefined : load} />
        <OfflineNote show={fromPhone} />

        {!day ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <Text style={{ color: c.text, fontWeight: "800", flex: 1 }}>{day.project.name}</Text>
              <Pill text={waiting ? tx("Waiting to send") : status ? tx(status) : tx("Not started")} color={waiting ? CON.amber : reportColor(status)} />
            </View>

            {d && (
              <Card>
                <SectionTitle icon="clipboard-text-clock-outline" text={tx("Recorded today")} color={CON.sky} />
                <Text style={{ color: c.text }}>
                  {tx("Workers")}: {d.present + d.halfDay}{d.halfDay ? ` (${d.halfDay} ${tx("half day")})` : ""}
                  {isAdmin && d.labour > 0 ? ` · ${formatInr(d.labour)}` : ""}
                </Text>
                {d.byTrade.length > 0 && <Text style={{ color: c.textMuted, fontSize: 13 }}>{d.byTrade.map((b) => `${tx(b.trade)} ${b.count}`).join(" · ")}</Text>}
                {d.materials.map((m, i) => (
                  <Text key={i} style={{ color: c.textMuted, fontSize: 13 }}>• {tx(m.kind)}: {m.name} {fmtQty(m.quantity)} {m.unit}</Text>
                ))}
                {d.tasksDone.map((t, i) => <Text key={`t${i}`} style={{ color: CON.green, fontSize: 13 }}>✓ {t}</Text>)}
                {d.issuesRaised.map((t, i) => <Text key={`i${i}`} style={{ color: t.causesDelay ? CON.red : CON.amber, fontSize: 13 }}>⚠ {t.title}</Text>)}
                {!locked && (
                  <Button mode="text" icon="text-box-plus-outline" textColor={CON.sky} onPress={fillFromDay} style={{ alignSelf: "flex-start", marginTop: 4 }}>
                    {tx("Add this to the report")}
                  </Button>
                )}
              </Card>
            )}

            <Card>
              <Text style={{ color: c.textMuted, marginBottom: 6 }}>{tx("Weather")}</Text>
              <View style={[styles.wrap, { marginBottom: 12 }]}>
                {WEATHER.map((w) => (
                  <Chip key={w} selected={f.weather === w} disabled={locked} onPress={() => set("weather", f.weather === w ? "" : w)}>{tx(w)}</Chip>
                ))}
              </View>
              <View style={{ gap: 12 }}>
                <VoiceTextField fieldName="workDone" label={tx("Work done today")} value={f.workDone} onChangeText={(v) => set("workDone", v)}
                  multiline maxLength={2000} editable={!locked} recordingField={recordingField} onToggleVoice={toggleVoice} enableSuggestions={false} />
                <VoiceTextField fieldName="plannedTomorrow" label={tx("Plan for tomorrow")} value={f.plannedTomorrow} onChangeText={(v) => set("plannedTomorrow", v)}
                  multiline maxLength={1000} editable={!locked} recordingField={recordingField} onToggleVoice={toggleVoice} enableSuggestions={false} />
                <VoiceTextField fieldName="delays" label={tx("Delays and problems")} value={f.delays} onChangeText={(v) => set("delays", v)}
                  multiline maxLength={1000} editable={!locked} recordingField={recordingField} onToggleVoice={toggleVoice} enableSuggestions={false} />
                <TextInput mode="outlined" label={tx("Other notes")} value={f.notes} onChangeText={(v) => set("notes", v)} multiline maxLength={1000} editable={!locked} />
              </View>

              <Text style={{ color: c.textMuted, marginTop: 12 }}>{tx("Overall progress of the project")}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
                <IconButton icon="minus" disabled={locked} onPress={() => set("progressPct", Math.max(0, (f.progressPct ?? 0) - 5))} accessibilityLabel={tx("Less")} />
                <Text style={{ color: c.text, fontSize: 24, fontWeight: "900", minWidth: 70, textAlign: "center" }}>{f.progressPct ?? 0}%</Text>
                <IconButton icon="plus" disabled={locked} onPress={() => set("progressPct", Math.min(100, (f.progressPct ?? 0) + 5))} accessibilityLabel={tx("More")} />
              </View>
            </Card>

            <Card>
              <SectionTitle icon="camera-outline" text={`📸 ${tx("Photos of the day")}`} color="#db2777" />
              <ConPhotos key={date} projectId={projectId} date={date} entity="Report" title="Report photo" onMessage={setMessage} />
            </Card>

            {locked ? (
              <Text style={{ color: CON.green, textAlign: "center", fontWeight: "700" }}>{tx("Approved by the admin. Ask them to change it.")}</Text>
            ) : (
              <View style={{ gap: 10 }}>
                {status !== "Submitted" && status !== "Approved" && (
                  <Button mode="contained" buttonColor={CON.accent} icon="send-check-outline" onPress={() => save(true)} loading={saving === "submit"} disabled={!!saving}
                    contentStyle={{ height: 50 }} style={{ borderRadius: 12 }}>
                    {tx("Send for approval")}
                  </Button>
                )}
                <Button mode="outlined" icon="content-save-outline" onPress={() => save(false)} loading={saving === "draft"} disabled={!!saving || !dirty} style={{ borderRadius: 12 }}>
                  {tx(status === "Submitted" || status === "Approved" ? "Save changes" : "Save draft")}
                </Button>
              </View>
            )}

            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <Button mode="outlined" icon="whatsapp" onPress={shareText} style={{ flex: 1, borderRadius: 12 }}>{tx("Share text")}</Button>
              <Button mode="outlined" icon="file-pdf-box" onPress={() => void sharePdf()} style={{ flex: 1, borderRadius: 12 }}>{tx("Share PDF")}</Button>
            </View>

            {isAdmin && day.canApprove && !dirty && (
              <Card style={{ marginTop: 14 }}>
                <SectionTitle icon="check-decagram-outline" text={tx("Admin")} color={CON.green} />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button mode="contained" buttonColor={CON.green} style={{ flex: 1, borderRadius: 12 }} onPress={() => decide(true)} loading={saving === "approve"} disabled={!!saving}>
                    {tx("Approve")}
                  </Button>
                  <Button mode="outlined" textColor={CON.red} style={{ flex: 1, borderRadius: 12 }} onPress={() => decide(false)} loading={saving === "back"} disabled={!!saving}>
                    {tx("Send back")}
                  </Button>
                </View>
              </Card>
            )}
          </>
        )}
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
      {cheerNode}
    </View>
  );
}
