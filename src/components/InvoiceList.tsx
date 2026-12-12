import React, { useCallback, useState } from "react";
import { Linking, View } from "react-native";
import { Button, Text } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import { useAppTheme } from "../hooks/useAppTheme";
import { useTx } from "../i18n/site";
import { myInvoices, type Invoice } from "../api/moiPlans";

const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

/** 🧾 Payments of one product with their invoices (opens the printable invoice page in the browser). */
export default function InvoiceList({ product }: { product: "moitech" | "mahal" | "construction" }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [rows, setRows] = useState<Invoice[]>([]);
  useFocusEffect(
    useCallback(() => {
      void myInvoices(product).then((r) => setRows(r.ok && r.data ? r.data : []));
    }, [product])
  );
  if (!rows.length) return null;
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: c.border }}>
      <Text style={{ color: c.text, fontWeight: "900", fontSize: 17, marginBottom: 4 }}>🧾 {tx("Payments and invoices")}</Text>
      {rows.map((r) => (
        <View key={r.orderId} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderTopWidth: 1, borderColor: c.border }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontWeight: "700" }}>{tx(r.item)}</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{r.number} · {day(r.date)} · ₹{Number(r.amount).toLocaleString("en-IN")}</Text>
          </View>
          <Button compact mode="outlined" onPress={() => void Linking.openURL(r.url)}>{tx("Invoice")}</Button>
        </View>
      ))}
    </View>
  );
}
