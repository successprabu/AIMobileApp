import React, { useEffect, useState } from "react";
import axios from "axios";
import { Button, Dialog, Portal, Text } from "react-native-paper";
import { useTx } from "../i18n/site";
import { navigationRef } from "../navigation/navRef";

type Refusal = { message?: string; data?: { code?: string; reason?: string; product?: string; functionId?: number; passPrice?: number; receipts?: number; receiptLimit?: number } };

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
  const [info, setInfo] = useState<Refusal | null>(null);
  useEffect(() => {
    install();
    const on = (r: Refusal) => setInfo(r);
    listeners.add(on);
    return () => {
      listeners.delete(on);
    };
  }, []);
  const d = info?.data ?? {};
  const reason = d.reason ?? "";
  const canPass = (d.functionId ?? 0) > 0 && !!d.passPrice && !["premium_feature", "helper_limit", "paid_feature"].includes(reason);

  const openPlans = () => {
    setInfo(null);
    if (navigationRef.isReady())
      (navigationRef as unknown as { navigate: (n: string, p?: object) => void }).navigate("Home",
        d.product === "mahal" ? { screen: "MahalPlan" } : { screen: "MoiPlans", params: { functionId: d.functionId || undefined } });
  };

  return (
    <Portal>
      <Dialog visible={!!info} onDismiss={() => setInfo(null)}>
        <Dialog.Title>{tx(TITLES[reason] ?? "Your free trial has ended")}</Dialog.Title>
        <Dialog.Content>
          <Text>{tx(info?.message ?? "")}</Text>
          {!!d.receiptLimit && <Text style={{ marginTop: 8, opacity: 0.7 }}>{tx("{{n}} of {{limit}} free receipts used", { n: d.receipts ?? 0, limit: d.receiptLimit })}</Text>}
          {canPass && (
            <Text style={{ marginTop: 12, fontWeight: "700" }}>
              {tx("Only one function this year?")} {tx("Pay once for this function: unlimited entries until 90 days after the function.")}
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
