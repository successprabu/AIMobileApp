import ProductArtwork from "../../components/ui/ProductArtwork";
import React, { useCallback, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { FAB, ProgressBar, Snackbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { getConPlan, getProjects, warmUpSites, type ConPlan, type ConProject, type ConProjects } from "../../api/construction";
import { formatInr } from "../../utils/formatCurrency";
import { FadeIn } from "../../components/mahal/MahalUi";
import { CON, Card, Empty, OfflineNote, Pill, reportColor, SectionTitle, Stat, SyncStrip, styles } from "../../components/construction/ConUi";
import { greeting, lineOfTheDay } from "../../components/construction/Cheer";

/** Construction home: today across all sites (admin) or the sites I work on (site staff). */
export default function ConstructionHomeScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const [data, setData] = useState<ConProjects | null>(null);
  const [fromPhone, setFromPhone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [plan, setPlan] = useState<ConPlan | null>(null);

  useLayoutEffect(() => navigation.setOptions({ title: tx("My sites") }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await getProjects();
    setRefreshing(false);
    if (r.ok && r.data) {
      setData(r.data);
      setFromPhone(!!r.fromPhone);
      // Keep each site's pages on the phone for when there is no signal at the site.
      if (!r.fromPhone) void warmUpSites(r.data.projects);
    } else {
      setData((d) => d ?? { projects: [], totals: emptyTotals, isAdmin: user?.userType === "CU" });
      setMessage(tx(r.message));
    }
  }, [tx, user?.userType]);

  useFocusEffect(
    useCallback(() => {
      void load();
      if (user?.userType === "CU") void getConPlan().then((r) => r.ok && !r.fromPhone && r.data && setPlan(r.data));
    }, [load, user?.userType])
  );

  const isAdmin = data?.isAdmin ?? user?.userType === "CU";
  const t = data?.totals;
  const open = (p: ConProject) => navigation.navigate("ConProject", { projectId: p.id, name: p.name });

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 24, backgroundColor: "#342316", marginBottom: 4 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: "#fff", fontSize: 22, fontWeight: "900" }}>
              {greeting().emoji} {tx(greeting().text)}, {String(user?.name ?? "")}!
            </Text>
            <Text style={{ color: "#ffebd5", marginTop: 4 }}>
              {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
            </Text>
          </View>
          <ProductArtwork productId="construction" />
        </View>
        <View style={{ backgroundColor: `${CON.accent}14`, borderRadius: 12, padding: 10, marginTop: 8, marginBottom: 12 }}>
          <Text style={{ color: c.text }}>{tx(lineOfTheDay())}</Text>
        </View>

        {plan && !plan.paid && (plan.ended || plan.daysLeft <= 7) && (
          <Pressable onPress={() => navigation.navigate("ConPlan")} accessibilityRole="button"
            style={{ flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, padding: 12, marginBottom: 12,
              borderColor: plan.ended ? CON.red : CON.amber, backgroundColor: `${plan.ended ? CON.red : CON.amber}14` }}>
            <Text style={{ fontSize: 24 }}>{plan.ended ? "⏰" : "🎁"}</Text>
            <Text style={{ color: c.text, flex: 1, fontWeight: "700" }}>
              {plan.ended ? tx("Your free month is over. Tap to choose a plan.") : tx("Free trial: {{n}} days left. Tap to see plans.", { n: plan.daysLeft })}
            </Text>
          </Pressable>
        )}
        <SyncStrip onSent={load} />
        <OfflineNote show={fromPhone} />

        {data === null ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : (
          <>
            {t && (
              <View style={[styles.grid, { marginBottom: 14 }]}>
                <Stat icon="account-hard-hat" value={t.workersToday} label={tx("Workers on site today")} color={CON.accent} />
                {isAdmin && <Stat icon="cash" value={formatInr(t.labourToday)} label={tx("Labour today")} color={CON.green} />}
                <Stat icon="alert-octagon-outline" value={t.openIssues} label={tx("Open issues")} color={t.delays ? CON.red : CON.amber} />
                <Stat icon="file-document-alert-outline" value={t.reportsMissing} label={tx("Sites without today's report")} color={CON.sky} />
                {isAdmin && (
                  <Stat icon="chart-donut" value={tx("Costs")} label={tx("Budget and costs")} color={CON.red} onPress={() => navigation.navigate("ConCosts")} />
                )}
                {isAdmin && (
                  <Stat icon="handshake-outline" value={tx("Dues")} label={tx("Subcontractors and suppliers")} color="#7c3aed" onPress={() => navigation.navigate("ConParties")} />
                )}
                {isAdmin && t.reportsToApprove > 0 && (
                  <Stat icon="check-decagram-outline" value={t.reportsToApprove} label={tx("Reports to approve")} color={CON.green}
                    onPress={() => navigation.navigate("ConReports", { status: "Submitted" })} />
                )}
              </View>
            )}

            <SectionTitle icon="crane" text={`🏗️ ${tx(isAdmin ? "Projects" : "My sites")}`} />
            {data.projects.length === 0 ? (
              <Card>
                <Empty icon="home-city-outline" title={`🚧 ${tx(isAdmin ? "No projects yet" : "You are not on any site yet")}`}
                  text={tx(isAdmin ? "Add your first project, then add workers and site staff." : "Ask your admin to add you to a project.")} />
              </Card>
            ) : (
              data.projects.map((p, i) => (
                <FadeIn key={p.id} index={i}>
                  <ProjectCard p={p} isAdmin={isAdmin} onPress={() => open(p)} />
                </FadeIn>
              ))
            )}
          </>
        )}
      </ScrollView>

      {isAdmin && (
        <FAB icon="plus" label={tx("New project")} color="#fff" style={{ position: "absolute", right: 16, bottom: 24, backgroundColor: CON.accent }}
          onPress={() => navigation.navigate("ConProjectForm")} />
      )}
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}

const emptyTotals = { activeProjects: 0, workersToday: 0, labourToday: 0, openTasks: 0, openIssues: 0, delays: 0, reportsMissing: 0, reportsToApprove: 0 };

function ProjectCard({ p, isAdmin, onPress }: { p: ConProject; isAdmin: boolean; onPress: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const statusColor = p.status === "Active" ? CON.green : p.status === "OnHold" ? CON.amber : CON.steel;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={p.name}
      style={({ pressed }) => [styles.card, { backgroundColor: c.card, opacity: pressed ? 0.8 : p.isActive ? 1 : 0.55 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: `${CON.accent}1f`, alignItems: "center", justifyContent: "center" }}>
          <MaterialCommunityIcons name="office-building-cog-outline" size={24} color={CON.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontWeight: "800", fontSize: 16 }} numberOfLines={1}>{p.name}</Text>
          <Text style={{ color: c.textMuted, fontSize: 13 }} numberOfLines={1}>{[p.city, p.clientName].filter(Boolean).join(" · ") || p.code || ""}</Text>
        </View>
        <Pill text={tx(p.status === "OnHold" ? "On hold" : p.status)} color={statusColor} />
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
        <ProgressBar progress={Math.min(1, (p.progressPct || 0) / 100)} color={CON.accent} style={{ flex: 1, height: 8, borderRadius: 4 }} />
        <Text style={{ color: c.text, fontWeight: "800", width: 44, textAlign: "right" }}>{p.progressPct || 0}%</Text>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 10 }}>
        <Mini icon="account-hard-hat" text={tx("{{n}} on site", { n: p.workersToday })} />
        {isAdmin && p.labourToday > 0 && <Mini icon="cash" text={formatInr(p.labourToday)} />}
        <Mini icon="clipboard-check-outline" text={tx("{{n}} tasks", { n: p.openTasks })} />
        <Mini icon="alert-octagon-outline" text={tx("{{n}} issues", { n: p.openIssues })} color={p.delays ? CON.red : undefined} />
        <Mini icon="notebook-edit-outline" text={p.reportToday ? tx(p.reportToday) : tx("No report today")} color={reportColor(p.reportToday)} />
        {isAdmin && p.budgetPct != null && (
          <Mini icon="bank-outline" text={`${p.budgetPct}% ${tx("of budget")}`} color={p.budgetPct >= 100 ? CON.red : p.budgetPct >= 80 ? CON.amber : CON.green} />
        )}
      </View>
    </Pressable>
  );
}

function Mini({ icon, text, color }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; text: string; color?: string }) {
  const { theme } = useAppTheme();
  const col = color ?? theme.colors.textMuted;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <MaterialCommunityIcons name={icon} size={16} color={col} />
      <Text style={{ color: col, fontSize: 13, fontWeight: "600" }}>{text}</Text>
    </View>
  );
}
