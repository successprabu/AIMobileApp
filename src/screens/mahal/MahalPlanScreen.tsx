import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, AppState, Linking, RefreshControl, ScrollView, View } from "react-native";
import { Button, Snackbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { appOrder, autoPayStart, getMahalPlan, type MahalPlan } from "../../api/moiPlans";
import AutoPayStatus from "../../components/AutoPayStatus";
import InvoiceList from "../../components/InvoiceList";

const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

const FEATURES = [
  "Unlimited halls, bookings and staff",
  "Online booking page and booking requests",
  "Payments, receipts and GST invoices",
  "Expenses, profit and reports",
  "Reminders on your phone",
  "AI booking assistant and follow-ups",
];

/**
 * 💎 Mahal Management plans in the app: the free month or paid plan, Monthly ₹4,999 / Yearly ₹49,999, each paid once
 * or with AutoPay. Paying opens the website's pay page in the phone's browser; coming back refreshes.
 */
export default function MahalPlanScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const navigation = useNavigation();
  const [plan, setPlan] = useState<MahalPlan | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState("");
  const [snack, setSnack] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: `💎 ${tx("Plans and prices")}` }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await getMahalPlan();
    setRefreshing(false);
    if (r.ok && r.data) {
      setPlan(r.data);
      setError("");
    } else setError(r.message);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void load();
    });
    return () => sub.remove();
  }, [load]);

  const pay = async (cycle: "monthly" | "yearly", auto: boolean) => {
    if (plan && !plan.isOwner) {
      setSnack(tx("Only the hall owner can pay for the plan."));
      return;
    }
    const key = `${cycle}${auto ? "-auto" : ""}`;
    setBusy(key);
    const id = cycle === "yearly" ? "mahal-yearly" : "mahal-monthly";
    const r = auto ? await autoPayStart(id, cycle) : await appOrder(id, cycle);
    setBusy("");
    if (!r.ok || !r.data?.payUrl) {
      setSnack(tx(r.message || "Payment could not start. Please try again."));
      return;
    }
    void Linking.openURL(r.data.payUrl);
  };

  const card = (cycle: "monthly" | "yearly") => {
    const yearly = cycle === "yearly";
    const color = yearly ? "#d97706" : "#7c3aed";
    return (
      <View key={cycle} style={{ backgroundColor: c.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: yearly ? 2 : 1, borderColor: yearly ? color : c.border }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ fontSize: 26 }}>{yearly ? "🏆" : "📅"}</Text>
          <Text style={{ color: c.text, fontWeight: "900", fontSize: 18, flex: 1 }}>{tx(yearly ? "Yearly" : "Monthly")}</Text>
          {yearly && <Text style={{ color, fontWeight: "800" }}>⭐ {tx("Most popular")}</Text>}
        </View>
        <Text style={{ color: c.text, fontWeight: "900", fontSize: 30, marginTop: 6 }}>
          {inr(yearly ? plan!.yearly : plan!.monthly)} <Text style={{ color: c.textMuted, fontSize: 14, fontWeight: "400" }}>{tx(yearly ? "/year" : "/month")}</Text>
        </Text>
        {yearly && <Text style={{ color, fontWeight: "700" }}>{tx("Save {{amount}} a year", { amount: inr(plan!.yearlySaving) })}</Text>}
        {FEATURES.map((f) => (
          <View key={f} style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
            <MaterialCommunityIcons name="check-circle" size={18} color="#10b981" />
            <Text style={{ color: c.text, flex: 1 }}>{tx(f)}</Text>
          </View>
        ))}
        {plan!.isOwner && (
          <View style={{ gap: 8, marginTop: 12 }}>
            <Button mode="contained" buttonColor={color} style={{ borderRadius: 12 }} loading={busy === cycle} disabled={!!busy} onPress={() => void pay(cycle, false)}>
              {`${tx(yearly ? "Choose Yearly" : "Choose Monthly")} · ${tx("Pay once")}`}
            </Button>
            {!plan!.autoPay && (
              <Button mode="outlined" icon="autorenew" textColor={color} style={{ borderRadius: 12, borderColor: color }} loading={busy === `${cycle}-auto`} disabled={!!busy}
                onPress={() => void pay(cycle, true)}>
                {tx(yearly ? "AutoPay: renews every year" : "AutoPay: renews every month")}
              </Button>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        {!plan && !error && <ActivityIndicator style={{ marginTop: 32 }} />}
        {!!error && <Text style={{ color: c.danger }}>{tx(error)}</Text>}
        {plan && (
          <>
            <View style={{ backgroundColor: c.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 2, borderColor: plan.ended ? "#dc2626" : plan.paid ? "#10b981" : "#6366f1" }}>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("Your plan")}</Text>
              <Text style={{ color: c.text, fontWeight: "900", fontSize: 18 }}>
                {tx(plan.paid ? plan.plan : "Free month")} · {plan.ended ? tx("Ended on {{date}}", { date: day(plan.endDate) }) : tx("Until {{date}}", { date: day(plan.endDate) })}
              </Text>
              <Text style={{ color: c.text, marginTop: 8 }}>
                {plan.ended
                  ? `⏰ ${tx("Your free month has ended. Choose a plan to add or confirm bookings. Everything else keeps working.")}`
                  : !plan.paid
                    ? `🎁 ${tx("Every feature is free for your first month.")} ${tx("{{n}} days left", { n: plan.daysLeft })}`
                    : `✅ ${tx("{{n}} days left", { n: plan.daysLeft })}`}
              </Text>
            </View>
            {plan.isOwner && <AutoPayStatus product="mahal" />}
            {plan.isOwner && <InvoiceList product="mahal" />}
            {card("monthly")}
            {card("yearly")}
            <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 4 }}>
              🔒 {tx("Payment opens in your browser (Razorpay: UPI, card or net banking).")} {tx("Your plan switches on as soon as the payment goes through.")}
            </Text>
          </>
        )}
      </ScrollView>
      <Snackbar visible={!!snack} onDismiss={() => setSnack("")} duration={4000}>{snack}</Snackbar>
    </View>
  );
}
