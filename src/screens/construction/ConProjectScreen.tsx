import React, { useCallback, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Button, IconButton, ProgressBar, Snackbar, Text } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { getProjectDashboard, type ProjectDashboard } from "../../api/construction";
import { formatInr } from "../../utils/formatCurrency";
import { ActionTile, CON, Card, OfflineNote, Pill, reportColor, SectionTitle, Stat, SyncStrip, styles } from "../../components/construction/ConUi";
import ConProjectNav from "../../components/construction/ConProjectNav";
import { budgetColor } from "./ConCostsScreen";

/** One site: today's numbers and the day's jobs, one tap each. */
export default function ConProjectScreen({ navigation, route }: MainStackProps<"ConProject">) {
  const { projectId, name } = route.params;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [d, setD] = useState<ProjectDashboard | null>(null);
  const [fromPhone, setFromPhone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => {
    navigation.setOptions({
      title: d?.project.name ?? name ?? tx("Project"),
      headerRight: d?.isAdmin
        ? () => <IconButton icon="pencil-outline" iconColor={c.headerText} onPress={() => navigation.navigate("ConProjectForm", { projectId })} accessibilityLabel={tx("Edit project")} />
        : undefined,
    });
  }, [navigation, d, name, projectId, tx, c.headerText]);

  const load = useCallback(async () => {
    const r = await getProjectDashboard(projectId);
    setRefreshing(false);
    if (r.ok && r.data) {
      setD(r.data);
      setFromPhone(!!r.fromPhone);
    } else setMessage(tx(r.message));
  }, [projectId, tx]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const go = {
    attendance: () => navigation.navigate("ConAttendance", { projectId }),
    report: () => navigation.navigate("ConDailyReport", { projectId }),
    materials: () => navigation.navigate("ConMaterials", { projectId }),
    tasks: () => navigation.navigate("ConTasks", { projectId, kind: "Task" }),
    issues: () => navigation.navigate("ConTasks", { projectId, kind: "Issue" }),
    reports: () => navigation.navigate("ConReports", { projectId }),
    photos: () => navigation.navigate("ConPhotos", { projectId }),
    wages: () => navigation.navigate("ConLabour", { projectId }),
    timeline: () => navigation.navigate("ConTimeline", { projectId }),
    period: () => navigation.navigate("ConPeriodReport", { projectId }),
    expenses: () => navigation.navigate("ConExpenses", { projectId }),
    costs: () => navigation.navigate("ConCosts", { projectId }),
    parties: () => navigation.navigate("ConParties", { projectId }),
    history: () => navigation.navigate("ConHistory", { projectId }),
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ConProjectNav projectId={projectId} current="ConProject" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <SyncStrip onSent={load} />
        <OfflineNote show={fromPhone} />
        {!d ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : (
          <>
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={{ color: c.text, fontWeight: "800", flex: 1 }} numberOfLines={2}>
                  {[d.project.address, d.project.city].filter(Boolean).join(", ") || d.project.clientName || d.project.name}
                </Text>
                <Pill text={tx(d.project.status === "OnHold" ? "On hold" : d.project.status)} color={d.project.status === "Active" ? CON.green : CON.amber} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
                <ProgressBar progress={Math.min(1, (d.project.progressPct || 0) / 100)} color={CON.accent} style={{ flex: 1, height: 10, borderRadius: 5 }} />
                <Text style={{ color: c.text, fontWeight: "900" }}>{d.project.progressPct || 0}%</Text>
              </View>
              {!!d.project.endDate && (
                <Text style={{ color: c.textMuted, marginTop: 6, fontSize: 13 }}>
                  {tx("Completion")}: {new Date(d.project.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </Text>
              )}
            </Card>

            <SectionTitle icon="calendar-today" text={`📅 ${tx("Today")}`} />
            <View style={[styles.grid, { marginBottom: 14 }]}>
              <Stat icon="account-check-outline" value={d.today.present + d.today.halfDay} label={tx("Workers present")} onPress={go.attendance} />
              {d.isAdmin && <Stat icon="cash" value={formatInr(d.today.labour)} label={tx("Labour today")} color={CON.green} />}
              <Stat icon="notebook-edit-outline" value={d.today.report ? tx(d.today.report) : tx("Not started")} label={tx("Daily report")}
                color={reportColor(d.today.report)} onPress={go.report} />
            </View>

            <SectionTitle icon="gesture-tap" text={`👇 ${tx("Record")}`} />
            <View style={[styles.grid, { marginBottom: 14, justifyContent: "space-between" }]}>
              <ActionTile icon="account-multiple-check-outline" label={`👷 ${tx("Attendance")}`} hint={tx("Workers and hours")} color={CON.accent} onPress={go.attendance} />
              <ActionTile icon="notebook-edit-outline" label={`📒 ${tx("Daily report")}`} hint={tx("Work done, delays")} color={CON.sky} onPress={go.report} />
              <ActionTile icon="camera-outline" label={`📸 ${tx("Site photos")}`} hint={tx("Progress pictures")} color="#db2777" onPress={go.photos} />
              <ActionTile icon="dump-truck" label={`🚚 ${tx("Materials")}`} hint={tx("Received and used")} color={CON.steel} onPress={go.materials} />
              <ActionTile icon="clipboard-check-outline" label={`✅ ${tx("Tasks")}`} hint={tx("{{n}} open", { n: d.openTasks })} color={CON.green} onPress={go.tasks} />
              <ActionTile icon="alert-octagon-outline" label={`⚠️ ${tx("Issues")}`} hint={tx("{{n}} open", { n: d.openIssues })} color={d.delays ? CON.red : CON.amber} onPress={go.issues} />
              <ActionTile icon="file-document-multiple-outline" label={`🗂️ ${tx("Past reports")}`} hint={tx("Every day's diary")} color="#7c3aed" onPress={go.reports} />
              <ActionTile icon="timeline-clock-outline" label={`🕒 ${tx("Timeline")}`} hint={tx("Everything that happened")} color="#0891b2" onPress={go.timeline} />
              <ActionTile icon="file-chart-outline" label={`📊 ${tx("Week / month")}`} hint={tx("Report to share")} color="#4f46e5" onPress={go.period} />
              <ActionTile icon="receipt" label={`🧾 ${tx("Expenses")}`} hint={tx("Machine hire, diesel, transport")} color={CON.sky} onPress={go.expenses} />
              {d.isAdmin && <ActionTile icon="cash-multiple" label={`💰 ${tx("Wages")}`} hint={tx("Pay and balances")} color={CON.green} onPress={go.wages} />}
              {d.isAdmin && <ActionTile icon="chart-donut" label={`📊 ${tx("Budget and costs")}`} hint={tx("Spent against the budget")} color={CON.red} onPress={go.costs} />}
              {d.isAdmin && <ActionTile icon="handshake-outline" label={`🤝 ${tx("Subcontractors")}`} hint={tx("Bills, suppliers, dues")} color="#7c3aed" onPress={go.parties} />}
              {d.isAdmin && <ActionTile icon="history" label={`🕘 ${tx("Change history")}`} hint={tx("Who changed what")} color={CON.steel} onPress={go.history} />}
            </View>

            {d.isAdmin && (
              <>
                {d.costs && (
                  <>
                    <SectionTitle icon="bank-outline" text={`💰 ${tx("Spent so far")}`} color={budgetColor(d.costs.budgetPct)} />
                    <Pressable onPress={go.costs} accessibilityRole="button" accessibilityLabel={tx("Budget and costs")}>
                      <Card>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <Text style={{ color: c.text, fontWeight: "900", fontSize: 20, flex: 1 }}>{formatInr(d.costs.spent)}</Text>
                          {d.costs.budgetPct != null && <Pill text={`${d.costs.budgetPct}% ${tx("of budget")}`} color={budgetColor(d.costs.budgetPct)} />}
                        </View>
                        {!!d.project.budget && (
                          <ProgressBar progress={Math.min(1, d.costs.spent / d.project.budget)} color={budgetColor(d.costs.budgetPct)}
                            style={{ height: 10, borderRadius: 5, marginTop: 8 }} />
                        )}
                        <Text style={{ color: c.textMuted, marginTop: 6, fontSize: 13 }}>
                          👷 {formatInr(d.costs.labour)} · 🧱 {formatInr(d.costs.materials)} · 🤝 {formatInr(d.costs.subcontract)} · 🧾 {formatInr(d.costs.expenses)}
                        </Text>
                        {!d.project.budget && <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 4 }}>{tx("No budget set. Add one on the project to see how much is left.")}</Text>}
                      </Card>
                    </Pressable>
                  </>
                )}
                <SectionTitle icon="chart-line" text={tx("Labour cost")} color={CON.green} />
                <View style={[styles.grid, { marginBottom: 14 }]}>
                  <Stat icon="calendar-week" value={formatInr(d.labourWeek)} label={tx("Last 7 days")} color={CON.green} />
                  <Stat icon="calendar-month" value={formatInr(d.labourMonth)} label={tx("This month")} color={CON.green} />
                  {d.project.budget ? <Stat icon="bank-outline" value={formatInr(d.project.budget)} label={tx("Budget")} color={CON.steel} /> : null}
                </View>
              </>
            )}

            <SectionTitle icon="account-group-outline" text={`👷 ${tx("Site team")}`} />
            <Card>
              {d.team.length === 0 ? (
                <Text style={{ color: c.textMuted }}>{tx("No supervisor or engineer on this site yet.")}</Text>
              ) : (
                d.team.map((m) => (
                  <View key={m.id} style={[styles.row, { borderColor: c.border }]}>
                    <Text style={{ fontSize: 22 }}>{m.role === "Engineer" ? "👷‍♂️" : "🦺"}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.text, fontWeight: "700" }}>{m.name}</Text>
                      <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx(m.role)}{m.phone ? ` · ${m.phone}` : ""}</Text>
                    </View>
                  </View>
                ))
              )}
              {d.isAdmin && (
                <Button mode="text" icon="account-edit-outline" onPress={() => navigation.navigate("ConProjectForm", { projectId })} style={{ alignSelf: "flex-start", marginTop: 4 }}>
                  {tx("Change site team")}
                </Button>
              )}
            </Card>

            <SectionTitle icon="alert-outline" text={tx("Needs attention")} color={CON.red} />
            <Card>
              <Line text={tx("Overdue tasks")} value={d.overdueTasks} bad={d.overdueTasks > 0} onPress={go.tasks} />
              <Line text={tx("Issues causing delay")} value={d.delays} bad={d.delays > 0} onPress={go.issues} />
              <Line text={tx("Workers absent today")} value={d.today.absent} onPress={go.attendance} />
              <Line text={tx("Materials running low")} value={d.lowStock ?? 0} bad={(d.lowStock ?? 0) > 0} onPress={go.materials} />
            </Card>

            {d.stock.length > 0 && (
              <>
                <SectionTitle icon="warehouse" text={tx("Material on site")} color={CON.steel} />
                <Card>
                  {d.stock.map((s) => (
                    <View key={s.materialId} style={[styles.row, { borderColor: c.border }]}>
                      <Text style={{ color: c.text, flex: 1, fontWeight: "600" }}>{s.name}{s.low ? ` ⚠️ ${tx("Low")}` : ""}</Text>
                      <Text style={{ color: s.balance < 0 || s.low ? CON.red : c.text, fontWeight: "800" }}>{fmtQty(s.balance)} {s.unit}</Text>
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

export const fmtQty = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString("en-IN");

function Line({ text, value, bad, onPress }: { text: string; value: number; bad?: boolean; onPress?: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <View style={[styles.row, { borderColor: c.border }]}>
      <Text style={{ color: c.text, flex: 1 }} onPress={onPress}>{text}</Text>
      <Text style={{ color: bad ? CON.red : c.textMuted, fontWeight: "900", fontSize: 16 }}>{value}</Text>
    </View>
  );
}
