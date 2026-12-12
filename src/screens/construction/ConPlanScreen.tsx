import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, AppState, Linking, RefreshControl, ScrollView, View } from "react-native";
import { Button, Snackbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { getConPlan, type ConPlan } from "../../api/construction";
import { appOrder } from "../../api/moiPlans";
import InvoiceList from "../../components/InvoiceList";
import { formatInr } from "../../utils/formatCurrency";
import { CON, Card, Pill } from "../../components/construction/ConUi";

/** What every plan includes (same list as the website's Construction tab). */
const FEATURES = [
  "Sites with their own site team",
  "Daily attendance with overtime",
  "Daily reports with site photos, PDF and WhatsApp",
  "Materials, tasks and site issues",
  "Workers, wages, advances and payments",
  "Works offline at the site",
];

/**
 * 💎 Plans and prices, as on the website's Pricing page: 1 month free, then ₹399 a month or ₹3,990 a year.
 * The admin pays online: the order is made here and paid on the website's pay page in the phone's browser
 * (Razorpay: UPI, card, net banking); coming back to the app refreshes the plan.
 */
export default function ConPlanScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const [plan, setPlan] = useState<ConPlan | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState("");
  const [snack, setSnack] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: `💎 ${tx("Plans and prices")}` }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await getConPlan();
    setRefreshing(false);
    if (r.ok && r.data) setPlan(r.data);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  // Back from the browser after paying: refresh the plan.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void load();
    });
    return () => sub.remove();
  }, [load]);

  const buy = async (cycle: "monthly" | "yearly") => {
    if (plan && !plan.isAdmin) {
      setSnack(tx("Only the company admin can pay for the plan."));
      return;
    }
    setBusy(cycle);
    const r = await appOrder(cycle === "yearly" ? "construction-yearly" : "construction-monthly", cycle);
    setBusy("");
    if (!r.ok || !r.data?.payUrl) {
      setSnack(tx(r.message || "Payment could not start. Please try again."));
      return;
    }
    void Linking.openURL(r.data.payUrl);
  };
  const whatsappHelp = () => {
    const who = `${String(user?.name ?? "")} (${String(user?.primary_phone ?? "")})`;
    void Linking.openURL(`https://wa.me/${plan?.whatsapp ?? "918050386769"}?text=${encodeURIComponent(`Hi MySuccess, I need help with the Construction App plan. ${who}`)}`);
  };

  const p = plan?.prices ?? { monthly: 399, yearly: 3990, yearlySaving: 798 };
  const end = plan?.endDate ? new Date(plan.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        {!plan ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : (
          <Card style={{ borderWidth: 2, borderColor: plan.ended ? CON.red : plan.paid ? CON.green : CON.accent }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text style={{ fontSize: 34 }}>{plan.paid ? "🏆" : plan.ended ? "⏰" : "🎁"}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: "900", fontSize: 18 }}>{tx(plan.paid ? plan.plan : "Free trial")}</Text>
                {!!end && (
                  <Text style={{ color: c.textMuted }}>
                    {plan.ended ? tx("Ended on {{date}}", { date: end }) : tx("Until {{date}}", { date: end })}
                  </Text>
                )}
              </View>
              {!plan.ended && !!plan.endDate && <Pill text={tx("{{n}} days left", { n: plan.daysLeft })} color={plan.daysLeft <= 7 ? CON.red : CON.green} />}
            </View>
            {!plan.paid && (
              <Text style={{ color: c.text, marginTop: 10 }}>
                {plan.ended
                  ? `⏰ ${tx("Your free month is over. Choose a plan below to keep going; your sites and records stay as they are.")}`
                  : `🎁 ${tx("Every feature is free for your first month. No card needed.")}`}
              </Text>
            )}
          </Card>
        )}

        <PlanCard
          emoji="📅" title={tx("Monthly")} price={formatInr(p.monthly)} period={tx("/month")} color={CON.green}
          note={tx("Pay month by month, stop anytime")} extra={tx("Phone and WhatsApp support")}
          onPress={() => void buy("monthly")} loading={busy === "monthly"} disabled={!!busy} button={tx("Choose Monthly")} />
        <PlanCard
          emoji="🏆" title={tx("Yearly")} price={formatInr(p.yearly)} period={tx("/year")} color={CON.amber} best
          note={`${tx("Best value: 2 months free")} · ${tx("Save {{amount}} a year", { amount: formatInr(p.yearlySaving) })}`}
          extra={tx("Priority support and free setup")}
          onPress={() => void buy("yearly")} loading={busy === "yearly"} disabled={!!busy} button={tx("Choose Yearly")} />

        {plan?.isAdmin && <InvoiceList product="construction" />}

        <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 4 }}>
          🔒 {tx("Payment opens in your browser (Razorpay: UPI, card or net banking).")} {tx("Your plan switches on as soon as the payment goes through.")}
        </Text>
        <Button icon="whatsapp" compact onPress={whatsappHelp} style={{ marginTop: 6 }}>{tx("Need help? WhatsApp us")}</Button>
      </ScrollView>
      <Snackbar visible={!!snack} onDismiss={() => setSnack("")} duration={4000}>{snack}</Snackbar>
    </View>
  );
}

function PlanCard({ emoji, title, price, period, color, note, extra, button, onPress, best, loading, disabled }: {
  emoji: string; title: string; price: string; period: string; color: string; note: string; extra: string; button: string; onPress: () => void; best?: boolean; loading?: boolean; disabled?: boolean;
}) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  return (
    <Card style={{ borderWidth: best ? 2 : 1, borderColor: best ? color : c.border }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ fontSize: 26 }}>{emoji}</Text>
        <Text style={{ color: c.text, fontWeight: "900", fontSize: 18, flex: 1 }}>{title}</Text>
        {best && <Pill text={`⭐ ${tx("Most popular")}`} color={color} />}
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, marginTop: 6 }}>
        <Text style={{ color: c.text, fontWeight: "900", fontSize: 30 }}>{price}</Text>
        <Text style={{ color: c.textMuted, marginBottom: 5 }}>{period}</Text>
      </View>
      <Text style={{ color, fontWeight: "700", marginBottom: 8 }}>{note}</Text>
      {[...FEATURES, extra].map((f) => (
        <View key={f} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 2 }}>
          <MaterialCommunityIcons name="check-circle" size={18} color={CON.green} />
          <Text style={{ color: c.text, flex: 1 }}>{tx(f)}</Text>
        </View>
      ))}
      <Button mode="contained" icon="credit-card-outline" buttonColor={color} onPress={onPress} loading={loading} disabled={disabled} style={{ marginTop: 12, borderRadius: 12 }} contentStyle={{ height: 48 }}>
        {button}
      </Button>
    </Card>
  );
}
