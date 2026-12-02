import React, { useCallback, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Chip, Snackbar, Text } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { listDailyReports, type ReportListRow } from "../../api/construction";
import { CON, Card, Empty, Pill, reportColor, styles } from "../../components/construction/ConUi";

const FILTERS = [
  { id: "", label: "All" },
  { id: "Submitted", label: "To approve" },
  { id: "Draft", label: "Draft" },
  { id: "Approved", label: "Approved" },
];

/** Past daily reports: for one project, or every site (the admin's approval list). */
export default function ConReportsScreen({ navigation, route }: MainStackProps<"ConReports">) {
  const projectId = route.params?.projectId;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [status, setStatus] = useState(route.params?.status ?? "");
  const [rows, setRows] = useState<ReportListRow[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: tx("Daily reports") }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await listDailyReports({ projectId, status: status || undefined });
    setRefreshing(false);
    setRows(r.ok ? r.data ?? [] : []);
    if (!r.ok) setMessage(tx(r.message));
  }, [projectId, status, tx]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <View style={[styles.wrap, { marginBottom: 12 }]}>
          {FILTERS.map((f) => <Chip key={f.id} selected={status === f.id} onPress={() => setStatus(f.id)}>{tx(f.label)}</Chip>)}
        </View>
        {rows === null ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : rows.length === 0 ? (
          <Card><Empty icon="notebook-outline" title={tx("No reports here")} /></Card>
        ) : (
          rows.map((r) => (
            <Pressable key={r.id} onPress={() => navigation.navigate("ConDailyReport", { projectId: r.projectId, date: r.reportDate.slice(0, 10) })}
              accessibilityRole="button" style={[styles.card, { backgroundColor: c.card }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontWeight: "800" }}>
                    {new Date(r.reportDate).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
                    {projectId ? "" : ` · ${r.projectName}`}
                  </Text>
                  {r.progressPct != null && <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("Progress")} {r.progressPct}%</Text>}
                </View>
                <Pill text={tx(r.status)} color={reportColor(r.status)} />
              </View>
              {!!r.workDone && <Text style={{ color: c.text, marginTop: 6 }} numberOfLines={3}>{r.workDone}</Text>}
              {!!r.delays && <Text style={{ color: CON.red, marginTop: 4, fontSize: 13 }} numberOfLines={2}>⚠ {r.delays}</Text>}
            </Pressable>
          ))
        )}
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
