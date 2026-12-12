import React, { useCallback, useState } from "react";
import { AppState, View } from "react-native";
import { Button, Text } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import { useAppTheme } from "../hooks/useAppTheme";
import { useTx } from "../i18n/site";
import { autoPayIsOn, myAutoPay, stopAutoPay, type AutoPayRow } from "../api/moiPlans";

/** 🔁 "AutoPay is on" with a Stop button, for one product; nothing when AutoPay is off. onChange after a stop. */
export default function AutoPayStatus({ product, onChange }: { product: "moitech" | "mahal" | "construction"; onChange?: (on: boolean) => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [row, setRow] = useState<AutoPayRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const load = useCallback(async () => {
    const r = await myAutoPay(product);
    const a = r.ok ? r.data?.autoPay ?? null : null;
    setRow(a);
    onChange?.(autoPayIsOn(a));
  }, [product, onChange]);
  useFocusEffect(
    useCallback(() => {
      void load();
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void load();
      });
      return () => sub.remove();
    }, [load])
  );
  if (!autoPayIsOn(row)) return note ? <Text style={{ color: c.textMuted, marginBottom: 12 }}>{note}</Text> : null;
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: "#10b981" }}>
      <Text style={{ color: c.text, fontWeight: "900" }}>🔁 {tx("AutoPay is on. Your plan renews by itself.")}</Text>
      <Text style={{ color: c.textMuted, marginTop: 2 }}>
        ₹{Number(row!.amount).toLocaleString("en-IN")} {tx(row!.billingCycle === "yearly" ? "/year" : "/month")}
      </Text>
      <Button compact mode="outlined" style={{ alignSelf: "flex-start", marginTop: 8 }} loading={busy} disabled={busy}
        onPress={async () => {
          setBusy(true);
          const r = await stopAutoPay(product);
          setBusy(false);
          setNote(tx(r.ok ? "AutoPay stopped. Your plan stays on until the end of this period." : r.message || "Could not stop AutoPay. Please try again."));
          void load();
        }}>
        {tx("Stop AutoPay")}
      </Button>
    </View>
  );
}
