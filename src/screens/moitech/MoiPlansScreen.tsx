import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, AppState, Linking, RefreshControl, ScrollView, View } from "react-native";
import { Button, Checkbox, RadioButton, Snackbar, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { appOrder, autoPayStart, forgetPrintBrand, getBrand, getMoiPlans, passOrder, planOrder, saveBrand, type Brand, type MoiPlanInfo } from "../../api/moiPlans";
import AutoPayStatus from "../../components/AutoPayStatus";
import { ACCESS_TERMS, MOI_COMPARE, MOI_PLANS, MONTHLY_PRICE, PASS_TERMS } from "../../constants/moiPlans";
import { moiStyles, dayText } from "./moiUi";
import InvoiceList from "../../components/InvoiceList";

const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * 💎 DigiMoi plans: the account's plan, the four plans (Free trial, ₹299 Function Pass, Standard and Premium yearly),
 * how the pass works (ticked before paying), and the Premium print name. Paying opens the website's pay page in the
 * browser; coming back refreshes the plan.
 */
export default function MoiPlansScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const navigation = useNavigation();
  const route = useRoute();
  const wantFn = Number((route.params as { functionId?: number } | undefined)?.functionId) || 0;
  const [info, setInfo] = useState<MoiPlanInfo | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [pick, setPick] = useState(0);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState("");
  const [snack, setSnack] = useState("");
  const [brand, setBrand] = useState<Brand>({ name: "", phone: "", line: "" });
  const [brandInfo, setBrandInfo] = useState<{ premium: boolean; canEdit: boolean } | null>(null);

  useLayoutEffect(() => navigation.setOptions({ title: `💎 ${tx("Plans and prices")}` }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await getMoiPlans();
    setRefreshing(false);
    if (!r.ok || !r.data) {
      setError(r.message);
      return;
    }
    setError("");
    setInfo(r.data);
    const open = r.data.functions.filter((f) => !f.passActive);
    setPick((p) => (open.some((f) => f.id === p) ? p : open.some((f) => f.id === wantFn) ? wantFn : open[0]?.id ?? 0));
    const b = await getBrand();
    if (b.ok && b.data) {
      setBrandInfo({ premium: b.data.premium, canEdit: b.data.canEdit });
      if (b.data.saved) setBrand({ name: b.data.saved.name ?? "", phone: b.data.saved.phone ?? "", line: b.data.saved.line ?? "" });
    }
  }, [wantFn]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  // Back from the browser after paying: refresh.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void load();
    });
    return () => sub.remove();
  }, [load]);

  const openPay = async (make: () => Promise<{ ok: boolean; message: string; data?: { payUrl: string } }>, key: string) => {
    setBusy(key);
    const r = await make();
    setBusy("");
    if (!r.ok || !r.data?.payUrl) {
      setSnack(tx(r.message || "Payment could not start. Please try again."));
      return;
    }
    void Linking.openURL(r.data.payUrl);
  };

  // ₹149 a month opens once access has ended or ends within 7 days (the server checks the same).
  const monthlyOpen = !!info && !info.active && (!!info.locked || (!!info.accessEnd && new Date(info.accessEnd).getTime() - Date.now() < 7 * 86400000));
  const fns = (info?.functions ?? []).filter((f) => !f.passActive);
  const chosen = fns.find((f) => f.id === pick);
  const cell = (v: boolean | string) =>
    v === true ? <MaterialCommunityIcons name="check-circle" size={18} color="#10b981" /> : v === false ? <Text style={{ color: c.textMuted }}>—</Text> : <Text style={{ color: c.text, fontSize: 12, textAlign: "center" }}>{tx(v)}</Text>;

  const current = info
    ? info.tier === "Unlimited"
      ? tx("Unlimited")
      : info.active
        ? `${tx(info.tier)} · ${tx("Until {{date}}", { date: dayText(info.endDate) })}`
        : tx(info.reason === "trial_ended" ? "Your free trial has ended" : "Free trial")
    : "";

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        {!info && !error && <ActivityIndicator style={{ marginTop: 32 }} />}
        {!!error && <Text style={{ color: c.danger, marginBottom: 12 }}>{tx(error)}</Text>}

        {info && (
          <View style={[moiStyles.card, { backgroundColor: c.card, borderWidth: 2, borderColor: info.active ? "#10b981" : "#6366f1" }]}>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("Your plan")}</Text>
            <Text style={{ color: c.text, fontWeight: "900", fontSize: 18 }}>{current}</Text>
            {!info.active && info.receiptLimit ? (
              <Text style={{ color: c.textMuted, marginTop: 2 }}>{tx("{{n}} of {{limit}} free receipts used", { n: info.receipts, limit: info.receiptLimit })}</Text>
            ) : null}
            {!!info.accessEnd && (
              <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: info.locked ? "#fee2e2" : "#eef2ff" }}>
                <Text style={{ color: info.locked ? "#991b1b" : "#3730a3", fontWeight: "800" }}>
                  {info.locked ? `🔒 ${tx("DigiMoi access ended on {{date}}", { date: dayText(info.accessEnd) })}` : tx("DigiMoi is open until {{date}}", { date: dayText(info.accessEnd) })}
                </Text>
                <Text style={{ color: info.locked ? "#991b1b" : "#3730a3", fontSize: 12, marginTop: 2 }}>
                  {tx("Please renew by {{date}} (within 3 months of the end date), otherwise your data will not be kept.", { date: dayText(info.keepDataUntil) })}
                </Text>
              </View>
            )}
            {!info.active && info.functions.some((f) => f.passActive) && (
              <View style={{ marginTop: 8 }}>
                {info.functions.filter((f) => f.passActive).map((f) => (
                  <Text key={f.id} style={{ color: c.text }}>🎟️ {f.functionName} · {tx("Pass till {{date}}", { date: dayText(f.passUntil) })}</Text>
                ))}
              </View>
            )}
          </View>
        )}

        {info?.owner && <AutoPayStatus product="moitech" />}
        {info?.owner && <InvoiceList product="moitech" />}

        {info?.owner && monthlyOpen && (
          <View style={[moiStyles.card, { backgroundColor: c.card, borderWidth: 2, borderColor: "#10B981" }]}>
            <Text style={{ color: c.text, fontWeight: "900", fontSize: 17 }}>⭐ {tx("Standard, month by month")}</Text>
            <Text style={{ color: c.text, fontWeight: "900", fontSize: 26, marginTop: 4 }}>
              {inr(info.prices.standardMonthly ?? MONTHLY_PRICE)} <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: "400" }}>{tx("/month")}</Text>
            </Text>
            <Text style={{ color: c.textMuted, marginTop: 2 }}>{tx("Everything in Standard. Opens DigiMoi again straight after payment.")}</Text>
            <View style={{ marginTop: 12, gap: 8 }}>
              <Button mode="contained" buttonColor="#10B981" style={{ borderRadius: 12 }} loading={busy === "monthly"} disabled={!!busy}
                onPress={() => void openPay(() => appOrder("standard", "monthly"), "monthly")}>
                {tx("Pay ₹{{n}} a month", { n: info.prices.standardMonthly ?? MONTHLY_PRICE })}
              </Button>
              <Button mode="outlined" icon="autorenew" textColor="#10B981" style={{ borderRadius: 12, borderColor: "#10B981" }} loading={busy === "monthly-auto"} disabled={!!busy}
                onPress={() => void openPay(async () => {
                  const r = await autoPayStart("standard", "monthly");
                  return { ok: r.ok, message: r.message, data: r.data ? { payUrl: r.data.payUrl } : undefined };
                }, "monthly-auto")}>
                {tx("AutoPay: renews every month")}
              </Button>
            </View>
          </View>
        )}

        {MOI_PLANS.map((p) => (
          <View key={p.id} style={[moiStyles.card, { backgroundColor: c.card, borderTopWidth: 4, borderTopColor: p.color }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text style={{ fontSize: 28 }}>{p.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: "900", fontSize: 17 }}>{tx(p.name)}</Text>
                <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx(p.description)}</Text>
              </View>
            </View>
            <Text style={{ color: c.text, fontWeight: "900", fontSize: 26, marginTop: 8 }}>
              {inr(p.price)} <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: "400" }}>{tx(p.period)}</Text>
            </Text>
            {p.features.map(([ok, text]) => (
              <View key={text} style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                <MaterialCommunityIcons name={ok ? "check-circle" : "close-circle-outline"} size={18} color={ok ? p.color : c.textMuted} />
                <Text style={{ color: ok ? c.text : c.textMuted, flex: 1 }}>{tx(text)}</Text>
              </View>
            ))}
            {info?.owner && !info.active && (p.id === "standard" || p.id === "premium") && (
              <View style={{ marginTop: 12, gap: 8 }}>
                <Button mode="contained" buttonColor={p.color} style={{ borderRadius: 12 }} loading={busy === p.id} disabled={!!busy}
                  onPress={() => void openPay(() => planOrder(p.id as "standard" | "premium"), p.id)}>
                  {`${tx(p.id === "standard" ? "Choose Standard" : "Choose Premium")} · ${tx("Pay once")}`}
                </Button>
                <Button mode="outlined" icon="autorenew" textColor={p.color} style={{ borderRadius: 12, borderColor: p.color }} loading={busy === `${p.id}-auto`} disabled={!!busy}
                  onPress={() => void openPay(async () => {
                    const r = await autoPayStart(p.id, "yearly");
                    return { ok: r.ok, message: r.message, data: r.data ? { payUrl: r.data.payUrl } : undefined };
                  }, `${p.id}-auto`)}>
                  {tx("AutoPay: renews every year")}
                </Button>
              </View>
            )}
            {info?.owner && info.active && info.tier === "Standard" && p.id === "premium" && (
              <Button mode="contained" buttonColor={p.color} style={{ marginTop: 12, borderRadius: 12 }} loading={busy === p.id} disabled={!!busy}
                onPress={() => void openPay(() => planOrder("premium"), p.id)}>
                {tx("Choose Premium")}
              </Button>
            )}
            {p.id === "pass" && <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 8 }}>{tx("One-time payment. No AutoPay.")}</Text>}
          </View>
        ))}

        {info?.owner && !info.active && info.passAvailable !== false && (
          <View style={[moiStyles.card, { backgroundColor: c.card, borderWidth: 1, borderColor: "#DC2626" }]}>
            <Text style={{ color: c.text, fontWeight: "900", fontSize: 17 }}>🎟️ {tx("How the ₹299 Function Pass works")}</Text>
            {PASS_TERMS.map((x, i) => (
              <Text key={x} style={{ color: c.text, marginTop: 6 }}>{i + 1}. {tx(x)}</Text>
            ))}
            {fns.length === 0 ? (
              <Text style={{ color: c.textMuted, marginTop: 12 }}>{tx("Add your function first, then buy the pass for it.")}</Text>
            ) : (
              <>
                <Text style={{ color: c.text, fontWeight: "800", marginTop: 14 }}>{tx("Which function is the pass for?")}</Text>
                <RadioButton.Group value={String(pick)} onValueChange={(v) => setPick(Number(v))}>
                  {fns.map((f) => (
                    <RadioButton.Item key={f.id} value={String(f.id)} position="leading" labelStyle={{ textAlign: "left", color: c.text }}
                      label={`${f.functionName} · ${dayText(f.functionDate)}${f.trial ? ` · ${tx("Free trial function")}` : ""}`} />
                  ))}
                </RadioButton.Group>
                {chosen && <Text style={{ color: c.textMuted }}>{tx("The pass keeps DigiMoi open until {{date}} (97 days from your registration). After that: ₹149 a month or a yearly plan.", { date: dayText(chosen.passEnds) })}</Text>}
                <Checkbox.Item status={agree ? "checked" : "unchecked"} onPress={() => setAgree((a) => !a)} position="leading"
                  label={tx("I have read how the pass works and I agree.")} labelStyle={{ textAlign: "left", fontWeight: "700", color: c.text }} />
                <Button mode="contained" buttonColor="#DC2626" style={{ borderRadius: 12 }} disabled={!agree || !pick || !!busy} loading={busy === "pass"}
                  onPress={() => void openPay(() => passOrder(pick), "pass")}>
                  {tx("Pay ₹{{n}}", { n: info.prices.pass })}
                </Button>
                <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 6, textAlign: "center" }}>{tx("Payment opens in your browser (Razorpay: UPI, card or net banking).")}</Text>
              </>
            )}
          </View>
        )}

        <View style={[moiStyles.card, { backgroundColor: c.card, borderWidth: 1, borderColor: "#6366f1" }]}>
          <Text style={{ color: c.text, fontWeight: "900", fontSize: 17 }}>⏳ {tx("How long DigiMoi stays open")}</Text>
          {ACCESS_TERMS.map((x) => (
            <Text key={x} style={{ color: c.text, marginTop: 6 }}>• {tx(x)}</Text>
          ))}
        </View>

        <View style={[moiStyles.card, { backgroundColor: c.card }]}>
          <Text style={{ color: c.text, fontWeight: "900", fontSize: 17, marginBottom: 6 }}>{tx("Compare DigiMoi plans")}</Text>
          <View style={{ flexDirection: "row", paddingVertical: 6, borderBottomWidth: 1, borderColor: c.border }}>
            <View style={{ flex: 2 }} />
            {MOI_PLANS.map((p) => <Text key={p.id} style={{ flex: 1, textAlign: "center", fontWeight: "800", fontSize: 11, color: p.color }}>{tx(p.name)}</Text>)}
          </View>
          {MOI_COMPARE.map(([label, ...cells]) => (
            <View key={label} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderColor: c.border }}>
              <Text style={{ flex: 2, color: c.text, fontSize: 12 }}>{tx(label)}</Text>
              {cells.map((v, i) => <View key={i} style={{ flex: 1, alignItems: "center" }}>{cell(v)}</View>)}
            </View>
          ))}
        </View>

        {brandInfo && (
          <View style={[moiStyles.card, { backgroundColor: c.card }]}>
            <Text style={{ color: c.text, fontWeight: "900", fontSize: 17 }}>🖨️ {tx("Your name on prints")} · {tx("Premium")}</Text>
            <Text style={{ color: c.textMuted, marginTop: 4 }}>{tx("Printers, organisers and halls: your name and phone print at the foot of receipt slips, the moi book and thank-you cards, instead of MySuccess.")}</Text>
            {!brandInfo.premium ? (
              <Text style={{ color: c.text, marginTop: 8, fontWeight: "700" }}>{tx("This comes with the Premium plan.")}</Text>
            ) : !brandInfo.canEdit ? (
              <Text style={{ color: c.textMuted, marginTop: 8 }}>{tx("Only the account owner can change this.")}</Text>
            ) : (
              <View style={{ gap: 8, marginTop: 10 }}>
                <TextInput mode="outlined" label={tx("Name to print (shop, hall or your name)")} value={brand.name} maxLength={80} onChangeText={(v) => setBrand((b) => ({ ...b, name: v }))} />
                <TextInput mode="outlined" label={tx("Phone (optional)")} value={brand.phone ?? ""} maxLength={20} keyboardType="phone-pad" onChangeText={(v) => setBrand((b) => ({ ...b, phone: v }))} />
                <TextInput mode="outlined" label={tx("Short line (optional), e.g. Wedding cards and printing")} value={brand.line ?? ""} maxLength={120} onChangeText={(v) => setBrand((b) => ({ ...b, line: v }))} />
                <Button mode="contained" style={{ borderRadius: 12 }} loading={busy === "brand"} disabled={!!busy}
                  onPress={async () => {
                    setBusy("brand");
                    const r = await saveBrand({ name: brand.name.trim(), phone: (brand.phone ?? "").trim(), line: (brand.line ?? "").trim() });
                    setBusy("");
                    forgetPrintBrand();
                    setSnack(tx(r.message || (r.ok ? "Saved" : "Something went wrong. Please try again.")));
                  }}>
                  {tx("Save")}
                </Button>
              </View>
            )}
          </View>
        )}
      </ScrollView>
      <Snackbar visible={!!snack} onDismiss={() => setSnack("")} duration={4000}>{snack}</Snackbar>
    </View>
  );
}
