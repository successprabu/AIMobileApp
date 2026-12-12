import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { getProjects, type ConProject } from "../../api/construction";
import Sheet from "../ui/Sheet";
import { CON } from "./ConUi";

export type ConSection =
  | "ConProject" | "ConAttendance" | "ConDailyReport" | "ConMaterials" | "ConPhotos" | "Task" | "Issue" | "ConTimeline" | "ConPeriodReport" | "ConLabour"
  | "ConExpenses" | "ConCosts" | "ConHistory";

const SECTIONS: { id: ConSection; emoji: string; label: string; adminOnly?: boolean }[] = [
  { id: "ConProject", emoji: "🏠", label: "Site" },
  { id: "ConAttendance", emoji: "👷", label: "Attendance" },
  { id: "ConDailyReport", emoji: "📒", label: "Report" },
  { id: "ConMaterials", emoji: "🚚", label: "Materials" },
  { id: "ConPhotos", emoji: "📸", label: "Photos" },
  { id: "Task", emoji: "✅", label: "Tasks" },
  { id: "Issue", emoji: "⚠️", label: "Issues" },
  { id: "ConTimeline", emoji: "🕒", label: "Timeline" },
  { id: "ConPeriodReport", emoji: "📊", label: "Week / month" },
  { id: "ConExpenses", emoji: "🧾", label: "Expenses" },
  { id: "ConLabour", emoji: "💰", label: "Wages", adminOnly: true },
  { id: "ConCosts", emoji: "📊", label: "Budget", adminOnly: true },
  { id: "ConHistory", emoji: "🕘", label: "History", adminOnly: true },
];

/**
 * The bar under the header on every site screen: the site's name (tap to switch site, staying on the same section)
 * and one tap to any other section (attendance → materials → photos…) without going back through the site list.
 */
export default function ConProjectNav({ projectId, current }: { projectId: number; current: ConSection }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const isAdmin = user?.userType === "CU";
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const [projects, setProjects] = useState<ConProject[]>([]);
  const [picking, setPicking] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const tabX = useRef<Record<string, number>>({});

  useEffect(() => {
    void getProjects().then((r) => setProjects((r.data?.projects ?? []).filter((p) => p.isActive)));
  }, []);

  const name = projects.find((p) => p.id === projectId)?.name ?? tx("Site");
  const sections = SECTIONS.filter((s) => !s.adminOnly || isAdmin);

  /** Opens a section of a site, in place of this screen (Back still goes to the site page). */
  const go = (section: ConSection, pid = projectId) => {
    if (section === current && pid === projectId) return;
    if (section === "ConProject") {
      if (pid === projectId) navigation.popTo("ConProject", { projectId: pid });
      else navigation.replace("ConProject", { projectId: pid });
      return;
    }
    if (section === "Task" || section === "Issue") navigation.replace("ConTasks", { projectId: pid, kind: section });
    else navigation.replace(section, { projectId: pid } as never);
  };

  const onLayoutTab = (id: string, x: number) => {
    tabX.current[id] = x;
    if (id === current) setTimeout(() => scroll.current?.scrollTo({ x: Math.max(0, x - 120), animated: false }), 0);
  };

  return (
    <View style={[styles.bar, { backgroundColor: c.surface, borderColor: c.border }]}>
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={`${tx("Change site")}: ${name}`}
          style={[styles.site, { backgroundColor: `${CON.accent}18`, borderColor: `${CON.accent}55` }]}>
          <Text style={{ fontSize: 14 }}>🏗️</Text>
          <Text style={{ color: c.text, fontWeight: "800", maxWidth: 130 }} numberOfLines={1}>{name}</Text>
          <MaterialCommunityIcons name="chevron-down" size={18} color={c.text} />
        </Pressable>
        {sections.map((s) => {
          const on = s.id === current;
          return (
            <Pressable key={s.id} onPress={() => go(s.id)} onLayout={(e) => onLayoutTab(s.id, e.nativeEvent.layout.x)}
              accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tx(s.label)}
              style={[styles.tab, on ? { backgroundColor: CON.accent, borderColor: CON.accent } : { borderColor: c.border }]}>
              <Text style={{ fontSize: 14 }}>{s.emoji}</Text>
              <Text style={{ color: on ? "#fff" : c.text, fontWeight: on ? "800" : "600", fontSize: 13 }}>{tx(s.label)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Sheet visible={picking} title={`🏗️ ${tx("Choose a site")}`} onClose={() => setPicking(false)}>
        {projects.map((p) => {
          const on = p.id === projectId;
          return (
            <Pressable key={p.id} onPress={() => { setPicking(false); go(current, p.id); }} accessibilityRole="button" accessibilityLabel={p.name}
              style={[styles.pick, { borderColor: c.border, backgroundColor: on ? `${CON.accent}14` : "transparent" }]}>
              <MaterialCommunityIcons name={on ? "radiobox-marked" : "radiobox-blank"} size={22} color={on ? CON.accent : c.textMuted} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: on ? "800" : "600" }}>{p.name}</Text>
                {!!p.city && <Text style={{ color: c.textMuted, fontSize: 12 }}>{p.city}</Text>}
              </View>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>{p.progressPct || 0}%</Text>
            </Pressable>
          );
        })}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, elevation: 2, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  row: { paddingHorizontal: 10, paddingVertical: 8, gap: 8, alignItems: "center" },
  site: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, minHeight: 38 },
  tab: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, minHeight: 38 },
  pick: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth },
});
