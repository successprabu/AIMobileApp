import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Image, RefreshControl, ScrollView, View } from "react-native";
import { Chip, Snackbar, Text } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { getTimeline, photoSource, type ConEvent, type ConEventType } from "../../api/construction";
import { CON, Card, Empty, OfflineNote } from "../../components/construction/ConUi";
import ConProjectNav from "../../components/construction/ConProjectNav";

const LOOK: Record<ConEventType, { emoji: string; color: string }> = {
  attendance: { emoji: "👷", color: CON.accent },
  report: { emoji: "📒", color: CON.sky },
  approved: { emoji: "🏆", color: CON.green },
  delay: { emoji: "⏱️", color: CON.red },
  material: { emoji: "🚚", color: CON.steel },
  task: { emoji: "📝", color: "#7c3aed" },
  issue: { emoji: "⚠️", color: CON.amber },
  done: { emoji: "✅", color: CON.green },
  photo: { emoji: "📸", color: "#db2777" },
  payment: { emoji: "💰", color: CON.green },
  expense: { emoji: "🧾", color: CON.sky },
  bill: { emoji: "🤝", color: "#7c3aed" },
};

const RANGES = [7, 14, 30];

/** 🕒 Everything that happened on the site, newest first, grouped by day. */
export default function ConTimelineScreen({ navigation, route }: MainStackProps<"ConTimeline">) {
  const { projectId } = route.params;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const [days, setDays] = useState(14);
  const [items, setItems] = useState<ConEvent[] | null>(null);
  const [fromPhone, setFromPhone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: `🕒 ${tx("Site timeline")}` }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await getTimeline(projectId, days);
    setRefreshing(false);
    setItems(r.ok ? r.data?.items ?? [] : []);
    setFromPhone(!!r.fromPhone);
    if (!r.ok) setMessage(tx(r.message));
  }, [projectId, days, tx]);

  useEffect(() => {
    void load();
  }, [load]);

  // Group by calendar day.
  const groups: { day: string; items: ConEvent[] }[] = [];
  (items ?? []).forEach((e) => {
    const day = new Date(e.at).toDateString();
    const g = groups[groups.length - 1];
    if (g && g.day === day) g.items.push(e);
    else groups.push({ day, items: [e] });
  });
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  const dayLabel = (d: string) =>
    d === today ? tx("Today") : d === yesterday ? tx("Yesterday") : new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ConProjectNav projectId={projectId} current="ConTimeline" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <OfflineNote show={fromPhone} />
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
          {RANGES.map((n) => (
            <Chip key={n} selected={days === n} onPress={() => setDays(n)}>{tx("{{n}} days", { n })}</Chip>
          ))}
        </View>

        {items === null ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : items.length === 0 ? (
          <Card><Empty icon="timeline-clock-outline" title={`🌱 ${tx("Nothing recorded yet")}`} text={tx("Attendance, reports, materials and photos show up here as the team records them.")} /></Card>
        ) : (
          groups.map((g) => (
            <View key={g.day} style={{ marginBottom: 6 }}>
              <Text style={{ color: c.textMuted, fontWeight: "800", marginBottom: 6, marginLeft: 4 }}>{dayLabel(g.day)}</Text>
              <Card style={{ paddingVertical: 6 }}>
                {g.items.map((e, i) => {
                  const look = LOOK[e.type] ?? LOOK.task;
                  const photoId = e.detail?.startsWith("photo:") ? Number(e.detail.slice(6)) : 0;
                  return (
                    <View key={`${e.at}${i}`} style={{ flexDirection: "row", gap: 10, paddingVertical: 8 }}>
                      <View style={{ alignItems: "center", width: 34 }}>
                        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: `${look.color}1f`, alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ fontSize: 17 }}>{look.emoji}</Text>
                        </View>
                        {i < g.items.length - 1 && <View style={{ width: 2, flex: 1, backgroundColor: c.border, marginTop: 2 }} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: c.text, fontWeight: "700" }}>{tx(e.title)}</Text>
                        {!!e.detail && !photoId && <Text style={{ color: c.textMuted, fontSize: 13 }} numberOfLines={3}>{e.detail}</Text>}
                        {photoId > 0 && (
                          <Image source={photoSource(photoId, user?.token as string | undefined, true)} style={{ width: 120, height: 80, borderRadius: 10, marginTop: 4, backgroundColor: c.border }} />
                        )}
                        <Text style={{ color: c.textMuted, fontSize: 11, marginTop: 2 }}>
                          {new Date(e.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}{e.by ? ` · ${e.by}` : ""}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </Card>
            </View>
          ))
        )}
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
