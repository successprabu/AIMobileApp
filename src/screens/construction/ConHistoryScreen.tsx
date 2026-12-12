import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";
import { Chip, Snackbar, Text } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { getHistory, type ConChange } from "../../api/construction";
import { CON, Card, Empty, styles } from "../../components/construction/ConUi";
import ConProjectNav from "../../components/construction/ConProjectNav";

/** What each kind of change is, with an emoji. Unknown kinds fall back to a pencil. */
const KIND: Record<string, { emoji: string; label: string }> = {
  "Attendance.Correct": { emoji: "👷", label: "Attendance corrected" },
  "Attendance.Remove": { emoji: "👷", label: "Attendance removed" },
  "DailyReport.Approve": { emoji: "✅", label: "Report approved" },
  "DailyReport.SendBack": { emoji: "↩️", label: "Report sent back" },
  "MaterialTxn.Reverse": { emoji: "🧱", label: "Material entry reversed" },
  "Photo.Remove": { emoji: "📸", label: "Photo removed" },
  "Payment.Remove": { emoji: "💰", label: "Wage payment removed" },
  "Expense.Correct": { emoji: "🧾", label: "Expense changed" },
  "Expense.Remove": { emoji: "🧾", label: "Expense removed" },
  "SubcontractBill.Remove": { emoji: "🤝", label: "Subcontractor bill removed" },
  "PartyPayment.Remove": { emoji: "💸", label: "Payment removed" },
  "Project.Budget": { emoji: "🏦", label: "Budget changed" },
  "Project.SiteLocation": { emoji: "📍", label: "Site location set" },
  "Material.MinStock": { emoji: "📦", label: "Low-stock level changed" },
  "Worker.Wage": { emoji: "💵", label: "Daily wage changed" },
  "Staff.Create": { emoji: "🦺", label: "Site staff added" },
  "Staff.Update": { emoji: "🦺", label: "Site staff changed" },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * 🕘 Admin: who changed what and when. Corrections to attendance, removed entries, approvals, budget and wage changes
 * are kept here even after the entry itself changes, so nothing is changed quietly.
 */
export default function ConHistoryScreen({ navigation, route }: MainStackProps<"ConHistory">) {
  const projectId = route.params?.projectId;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [days, setDays] = useState(30);
  const [items, setItems] = useState<ConChange[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: `🕘 ${tx("Change history")}` }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await getHistory(projectId, days);
    setRefreshing(false);
    if (r.ok && r.data) setItems(r.data);
    else {
      setItems([]);
      setMessage(tx(r.message));
    }
  }, [projectId, days, tx]);
  useEffect(() => {
    setItems(null);
    void load();
  }, [load]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {!!projectId && <ConProjectNav projectId={projectId} current="ConHistory" />}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <View style={[styles.wrap, { marginBottom: 12 }]}>
          {[7, 30, 90].map((d) => (
            <Chip key={d} selected={days === d} onPress={() => setDays(d)}>{tx("Last {{n}} days", { n: d })}</Chip>
          ))}
        </View>
        {items === null ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : items.length === 0 ? (
          <Card>
            <Empty icon="history" title={`🕘 ${tx("No changes in these days")}`}
              text={tx("Corrections, removed entries, approvals, budget and wage changes show up here with who made them.")} />
          </Card>
        ) : (
          <Card>
            {items.map((h) => {
              const k = KIND[`${h.entity}.${h.action}`];
              return (
                <View key={h.id} style={[styles.row, { borderColor: c.border, alignItems: "flex-start" }]}>
                  <Text style={{ fontSize: 20 }}>{k?.emoji ?? "✏️"}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{k ? tx(k.label) : `${h.entity} · ${h.action}`}</Text>
                    {!!h.detail && <Text style={{ color: c.text, fontSize: 13 }}>{h.detail}</Text>}
                    <Text style={{ color: c.textMuted, fontSize: 12 }}>
                      {when(h.changedAt)}{h.by ? ` · ${h.by}` : ""}{!projectId && h.site ? ` · ${h.site}` : ""}
                    </Text>
                  </View>
                </View>
              );
            })}
          </Card>
        )}
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
