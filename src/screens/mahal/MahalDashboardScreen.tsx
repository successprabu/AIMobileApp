import React, { useCallback, useState } from "react";
import MenuTiles from "../../components/dashboard/MenuTiles";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Button, Snackbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import type { MainStackParamList } from "../../navigation/types";
import { getMahalSummary, type MahalSummary } from "../../api/mahal";
import { BookingCard, FadeIn, StatTile } from "../../components/mahal/MahalUi";
import WelcomeBanner from "../../components/ui/WelcomeBanner";
import { listFollowUps } from "../../api/mahalAi";
import { formatCount, formatInr } from "../../utils/formatCurrency";
import RemindersCard from "../../components/mahal/RemindersCard";
import { useTx } from "../../i18n/site";
import { getMahalPlan, type MahalPlan } from "../../api/moiPlans";

type Nav = NativeStackNavigationProp<MainStackParamList>;

/** Mahal admin home: requests to answer, upcoming events, money, and a 12-month bookings chart. */
export default function MahalDashboardScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { user } = useAuth();
  const navigation = useNavigation<Nav>();
  const [s, setS] = useState<MahalSummary | null>(null);
  const [followUps, setFollowUps] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [plan, setPlan] = useState<MahalPlan | null>(null);
  const tx = useTx();
  // Staff logins (manager) don't see income or hall settings.
  const staff = user?.userType === "MS" || !!s?.isStaff;

  const load = useCallback(async () => {
    void getMahalPlan().then((r) => setPlan(r.ok && r.data ? r.data : null));
    const r = await getMahalSummary();
    setLoading(false);
    setRefreshing(false);
    if (r.ok) setS(r.data ?? null);
    else setMessage(r.message);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      // Rule-based on the server (no AI cost): how many customers to message today.
      void listFollowUps().then((r) => setFollowUps(r.ok && r.data ? r.data.open : null));
    }, [load])
  );

  const name = (user?.name as string) ?? "";
  const max = Math.max(1, ...(s?.months ?? []).map((m) => m.count));
  const thisMonth = new Date().toISOString().slice(0, 7);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        {plan && !plan.paid && (plan.ended || plan.daysLeft <= 7) && (
          <Pressable onPress={() => navigation.navigate("MahalPlan")}
            style={{ backgroundColor: plan.ended ? "#fee2e2" : "#fef3c7", borderRadius: 14, padding: 12, marginBottom: 12 }}>
            <Text style={{ color: "#7c2d12", fontWeight: "800" }}>
              {plan.ended
                ? `⏰ ${tx("Your free month has ended. Choose a plan to add or confirm bookings. Everything else keeps working.")}`
                : `⏳ ${tx("{{n}} days left", { n: plan.daysLeft })} · ${tx("Choose a plan to keep adding bookings.")}`}
            </Text>
            <Text style={{ color: "#7c2d12", marginTop: 4, textDecorationLine: "underline" }}>{tx("Plans and prices")} →</Text>
          </Pressable>
        )}
        <WelcomeBanner label="Welcome back" name={name} role="Your mahal at a glance" productId="mahal">
          <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
            <Button mode="contained" buttonColor="#fff" textColor={c.primary} icon="plus" style={styles.heroBtn} onPress={() => navigation.navigate("BookingForm", {})} disabled={s?.mahalCount === 0}>
              New booking
            </Button>
            {staff ? (
              <Button mode="outlined" textColor="#fff" icon="receipt-text-outline" style={[styles.heroBtn, { borderColor: "rgba(255,255,255,0.6)" }]} onPress={() => navigation.navigate("MahalExpenses")}>
                {tx("Expenses")}
              </Button>
            ) : (
              <Button mode="outlined" textColor="#fff" icon="office-building" style={[styles.heroBtn, { borderColor: "rgba(255,255,255,0.6)" }]} onPress={() => navigation.navigate("MyMahals")}>
                My mahals
              </Button>
            )}
          </View>
        </WelcomeBanner>

        {loading && !s ? (
          <ActivityIndicator style={{ marginTop: 32 }} color={c.primary} />
        ) : s && s.mahalCount === 0 ? (
          <FadeIn index={1} style={[styles.card, { backgroundColor: c.card, alignItems: "center" }]}>
            <MaterialCommunityIcons name="office-building-plus-outline" size={48} color={c.primary} />
            <Text style={{ color: c.text, fontWeight: "800", fontSize: 17, marginTop: 8 }}>Add your mahal to start taking bookings</Text>
            <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 4 }}>Enter capacity, rent and facilities, and turn on online booking.</Text>
            {!staff && <Button mode="contained" icon="plus" style={{ marginTop: 14, borderRadius: 12 }} onPress={() => navigation.navigate("MahalForm", {})}>Add mahal</Button>}
          </FadeIn>
        ) : s ? (
          <>
            <View style={styles.tiles}>
              <FadeIn index={1} style={styles.tileWrap}>
                <StatTile label="New requests" value={formatCount(s.pendingRequests)} icon="email-alert-outline" color={c.warning} onPress={() => navigation.navigate("MahalBookings", { tab: "Pending" })} />
              </FadeIn>
              <FadeIn index={2} style={styles.tileWrap}>
                <StatTile label="Upcoming events" value={formatCount(s.upcomingEvents)} icon="calendar-check" color={c.primary} onPress={() => navigation.navigate("MahalBookings", { tab: "Upcoming" })} />
              </FadeIn>
              {!staff && (
                <FadeIn index={3} style={styles.tileWrap}>
                  <StatTile label="This month's rent" value={formatInr(s.monthRevenue)} icon="currency-inr" color={c.success} onPress={() => navigation.navigate("MahalExpenses")} />
                </FadeIn>
              )}
              <FadeIn index={4} style={styles.tileWrap}>
                <StatTile label="Balance to collect" value={formatInr(s.balanceDue)} icon="wallet-outline" color="#0ea5e9" />
              </FadeIn>
              <FadeIn index={5} style={styles.tileWrap}>
                <StatTile label="Follow-ups today" value={followUps == null ? "…" : formatCount(followUps)} icon="message-badge-outline" color="#14b8a6" onPress={() => navigation.navigate("FollowUps")} />
              </FadeIn>
            </View>

            <FadeIn index={5}>
              <RemindersCard onMessage={setMessage} />
            </FadeIn>

            <FadeIn index={5} style={[styles.card, { backgroundColor: c.card }]}>
              <Text style={[styles.cardTitle, { color: c.text }]}>Bookings per month</Text>
              <View style={styles.chart} accessibilityLabel={`Bookings per month: ${s.months.map((m) => `${m.month} ${m.count}`).join(", ")}`}>
                {s.months.map((m) => {
                  const current = m.month === thisMonth;
                  return (
                    <View key={m.month} style={styles.barCol}>
                      <Text style={{ color: c.textMuted, fontSize: 10 }}>{m.count || ""}</Text>
                      <View style={[styles.bar, { height: `${(m.count / max) * 82}%`, backgroundColor: current ? c.primary : `${c.primary}88` }]} />
                      <Text style={{ color: current ? c.primary : c.textMuted, fontSize: 10, fontWeight: current ? "800" : "400" }}>
                        {new Date(`${m.month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "narrow" })}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </FadeIn>

            <MenuTiles role={staff ? "MS" : "MU"} />
            <View style={{ height: 12 }} />

            <FadeIn index={6} style={[styles.card, { backgroundColor: c.card }]}>
              <View style={styles.cardHead}>
                <Text style={[styles.cardTitle, { color: c.text }]}>Requests to answer</Text>
                <Pressable onPress={() => navigation.navigate("MahalBookings", { tab: "Pending" })}><Text style={{ color: c.primary, fontWeight: "700" }}>All</Text></Pressable>
              </View>
              {s.pending.length === 0 ? (
                <Text style={{ color: c.textMuted }}>All caught up. New requests from the booking site appear here.</Text>
              ) : (
                s.pending.map((b, i) => <BookingCard key={b.id} booking={b} index={i} onPress={() => navigation.navigate("MahalBookings", { tab: "Pending" })} />)
              )}
            </FadeIn>

            <FadeIn index={7} style={[styles.card, { backgroundColor: c.card }]}>
              <View style={styles.cardHead}>
                <Text style={[styles.cardTitle, { color: c.text }]}>Coming up</Text>
                <Pressable onPress={() => navigation.navigate("MahalBookings", { tab: "Upcoming" })}><Text style={{ color: c.primary, fontWeight: "700" }}>All</Text></Pressable>
              </View>
              {s.upcoming.length === 0 ? (
                <Text style={{ color: c.textMuted }}>No upcoming events.</Text>
              ) : (
                s.upcoming.map((b, i) => <BookingCard key={b.id} booking={b} index={i} onPress={() => navigation.navigate("MahalBookings", { tab: "Upcoming" })} />)
              )}
            </FadeIn>
          </>
        ) : null}
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 20, padding: 20, marginBottom: 14 },
  heroHi: { color: "rgba(255,255,255,0.85)" },
  heroTitle: { color: "#fff", fontSize: 22, fontWeight: "800", marginTop: 2 },
  heroBtn: { borderRadius: 12 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 14 },
  tileWrap: { flexGrow: 1, flexBasis: "45%" },
  card: { borderRadius: 16, padding: 16, marginBottom: 14, elevation: 1, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  cardTitle: { fontWeight: "800", fontSize: 16 },
  chart: { flexDirection: "row", alignItems: "flex-end", height: 140, gap: 4, marginTop: 12 },
  barCol: { flex: 1, height: "100%", alignItems: "center", justifyContent: "flex-end", gap: 4 },
  bar: { width: "70%", minHeight: 2, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
});
