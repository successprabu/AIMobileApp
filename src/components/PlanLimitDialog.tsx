import React, { useEffect, useState } from "react";
import { AppState, ScrollView, StyleSheet, View } from "react-native";
import axios from "axios";
import { Button, Dialog, Portal, Text } from "react-native-paper";
import { useTx } from "../i18n/site";
import { navigationRef } from "../navigation/navRef";
import { useAuth } from "../context/AuthContext";
import { getPlanStatus } from "../api/moiPlans";
import { ACCESS_TERMS, MONTHLY_PRICE } from "../constants/moiPlans";
import { useAppTheme } from "../hooks/useAppTheme";

type Lock = { accessEnd?: string | null; keepDataUntil?: string | null };
/** Screens that stay open while DigiMoi is locked: plans and payment, and help. */
const OPEN_WHILE_LOCKED = ["MoiPlans", "Help"];
const showDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "");

type Refusal = { message?: string; data?: { code?: string; reason?: string; product?: string; functionId?: number; passPrice?: number; receipts?: number; receiptLimit?: number; accessEnd?: string | null; keepDataUntil?: string | null } };

const listeners = new Set<(r: Refusal) => void>();
let installed = false;

/** Any DigiMoi API answer refused for plan reasons (code "plan_required") opens the dialog, on every screen. */
function install() {
  if (installed) return;
  installed = true;
  const check = (body: unknown) => {
    const b = body as Refusal & { result?: boolean };
    if (b && b.result === false && b.data?.code === "plan_required") listeners.forEach((l) => l(b));
  };
  axios.interceptors.response.use(
    (res) => {
      check(res?.data);
      return res;
    },
    (err) => {
      check((err as { response?: { data?: unknown } })?.response?.data);
      return Promise.reject(err);
    }
  );
}

const TITLES: Record<string, string> = {
  mahal_trial_ended: "Your free month has ended",
  mahal_plan_ended: "Your plan has ended",
  premium_feature: "A Premium feature",
  helper_limit: "Helper limit reached",
  paid_feature: "Comes with Standard and Premium",
  receipt_limit: "Free receipts used up",
  function_limit: "The free trial is for one function",
  user_limit: "The free trial is for the admin only",
  plan_ended: "Your plan has ended",
};

/** Mounted once inside the navigation container: explains why an entry was not saved and opens Plans and prices. */
export default function PlanLimitDialog() {
  const tx = useTx();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { user, signOut } = useAuth();
  const moiUser = user?.userType === "AU" || user?.userType === "NU";
  const [info, setInfo] = useState<Refusal | null>(null);
  // DigiMoi access ended (trial, 97-day pass or plan): a full-screen renew screen instead of the dialog.
  const [lock, setLock] = useState<Lock | null>(null);
  const [route, setRoute] = useState("");
  useEffect(() => {
    install();
    const on = (r: Refusal) => {
      if (r.data?.reason === "account_locked") setLock({ accessEnd: r.data.accessEnd, keepDataUntil: r.data.keepDataUntil });
      else setInfo(r);
    };
    listeners.add(on);
    return () => {
      listeners.delete(on);
    };
  }, []);
  // Checked when the app opens and each time it comes back (e.g. from paying in the browser).
  useEffect(() => {
    if (!moiUser) {
      setLock(null);
      return;
    }
    const check = () =>
      void getPlanStatus().then((r) => {
        if (!r.ok || !r.data || typeof r.data.plan !== "string") return;
        setLock(r.data.locked ? { accessEnd: r.data.accessEnd, keepDataUntil: r.data.keepDataUntil } : null);
      });
    check();
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") check();
    });
    return () => sub.remove();
  }, [moiUser]);
  useEffect(() => {
    const update = () => setRoute(navigationRef.isReady() ? (navigationRef.getCurrentRoute() as { name?: string } | undefined)?.name ?? "" : "");
    update();
    const unsub = navigationRef.addListener("state", update);
    return unsub;
  }, []);
  const go = (screen: string) => {
    if (navigationRef.isReady()) (navigationRef as unknown as { navigate: (n: string, p?: object) => void }).navigate("Home", { screen });
  };
  const d = info?.data ?? {};
  const reason = d.reason ?? "";
  const canPass = (d.functionId ?? 0) > 0 && !!d.passPrice && !["premium_feature", "helper_limit", "paid_feature"].includes(reason);

  const openPlans = () => {
    setInfo(null);
    if (navigationRef.isReady())
      (navigationRef as unknown as { navigate: (n: string, p?: object) => void }).navigate("Home",
        d.product === "mahal" ? { screen: "MahalPlan" } : { screen: "MoiPlans", params: { functionId: d.functionId || undefined } });
  };

  const showLock = !!lock && moiUser && !OPEN_WHILE_LOCKED.includes(route);
  return (
    <Portal>
      {showLock && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background, zIndex: 1000 }]}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 14 }}>
            <Text style={{ fontSize: 52, textAlign: "center" }}>🔒</Text>
            <Text style={{ color: c.text, fontSize: 24, fontWeight: "900", textAlign: "center" }}>{tx("DigiMoi is locked")}</Text>
            <Text style={{ color: c.textMuted, textAlign: "center" }}>
              {lock?.accessEnd
                ? tx("Your DigiMoi access ended on {{date}}. Renew to open DigiMoi again on web and mobile.", { date: showDate(lock.accessEnd) })
                : tx("Your DigiMoi access has ended. Renew to open DigiMoi again on web and mobile.")}
            </Text>
            {!!lock?.keepDataUntil && (
              <View style={{ backgroundColor: "#fef3c7", borderRadius: 12, padding: 12 }}>
                <Text style={{ color: "#92400e", fontWeight: "700" }}>
                  ⚠️ {tx("Please renew by {{date}} (within 3 months of the end date), otherwise your data will not be kept.", { date: showDate(lock.keepDataUntil) })}
                </Text>
              </View>
            )}
            <Button mode="contained" style={{ borderRadius: 12 }} contentStyle={{ paddingVertical: 6 }} onPress={() => go("MoiPlans")}>
              {tx("Pay ₹{{n}} a month", { n: MONTHLY_PRICE })}
            </Button>
            <Button mode="outlined" style={{ borderRadius: 12 }} onPress={() => go("MoiPlans")}>{tx("Choose a yearly plan")}</Button>
            <View style={{ backgroundColor: c.card, borderRadius: 12, padding: 12, gap: 6 }}>
              <Text style={{ color: c.text, fontWeight: "800" }}>{tx("How long DigiMoi stays open")}</Text>
              {ACCESS_TERMS.map((x) => (
                <Text key={x} style={{ color: c.text, fontSize: 13 }}>• {tx(x)}</Text>
              ))}
            </View>
            <View style={{ flexDirection: "row", justifyContent: "center", gap: 8 }}>
              <Button onPress={() => go("Help")}>{tx("Help & support")}</Button>
              <Button onPress={() => { setLock(null); void signOut(); }}>{tx("Sign out")}</Button>
            </View>
          </ScrollView>
        </View>
      )}
      <Dialog visible={!!info} onDismiss={() => setInfo(null)}>
        <Dialog.Title>{tx(TITLES[reason] ?? "Your free trial has ended")}</Dialog.Title>
        <Dialog.Content>
          <Text>{tx(info?.message ?? "")}</Text>
          {!!d.receiptLimit && <Text style={{ marginTop: 8, opacity: 0.7 }}>{tx("{{n}} of {{limit}} free receipts used", { n: d.receipts ?? 0, limit: d.receiptLimit })}</Text>}
          {canPass && (
            <Text style={{ marginTop: 12, fontWeight: "700" }}>
              {tx("Only one function this year?")} {tx("Pay once for this function: unlimited entries, and DigiMoi stays open for 97 days from your registration.")}
            </Text>
          )}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={() => setInfo(null)}>{tx("Close")}</Button>
          <Button mode="contained" onPress={openPlans}>{tx(canPass ? "Pay ₹{{n}}" : reason === "premium_feature" || reason === "helper_limit" ? "Choose Premium" : "Choose a plan", { n: d.passPrice ?? 299 })}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
