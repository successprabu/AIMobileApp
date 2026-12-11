import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Button, Snackbar, Switch, Text } from "react-native-paper";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { call } from "../../api/mahal";

type Summary = {
  function: { id: number; functionName?: string; funPersionNames?: string; functionDate?: string; mahalName?: string };
  guests: number;
  total: number;
  online: number;
  cash: number;
  villages: number;
  topVillages: { village: string; guests: number; amount: number }[];
  goldGifts: number;
  goldGrams: number;
};

const NAVY = "#0a1128";
const GOLD = "#d4a83a";
const IVORY = "#fbf7ee";
const inr = (n: number) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const day = (d?: string) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "");

/** Function-day summary card: a picture to share on WhatsApp or Status, with DigiMoi at the bottom. */
export default function SummaryCardScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const navigation = useNavigation();
  const { user } = useAuth();
  const functionId = Number(user?.functionId) || 0;
  const { width } = useWindowDimensions();
  const cardW = Math.min(width - 32, 480);
  const card = useRef<View>(null);
  const [data, setData] = useState<Summary | null>(null);
  const [message, setMessage] = useState("");
  const [showAmounts, setShowAmounts] = useState(true);
  const [busy, setBusy] = useState(false);

  useLayoutEffect(() => navigation.setOptions({ title: tx("Summary card") }), [navigation, tx]);
  useFocusEffect(
    useCallback(() => {
      if (!functionId) {
        setMessage(tx("Choose one of your functions first."));
        return;
      }
      void call<Summary>("get", "Family/Summary", undefined, { functionId }).then((r) => (r.ok && r.data ? setData(r.data) : setMessage(tx(r.message))));
    }, [functionId, tx])
  );

  const share = async () => {
    if (!card.current) return;
    setBusy(true);
    try {
      const uri = await captureRef(card, { format: "png", quality: 1, width: 1080, height: 1350 });
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: tx("Function summary card") });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const s = cardW / 480; // scale everything with the card width
  const fn = data?.function;
  const Box = ({ label, value, big }: { label: string; value: string; big?: boolean }) => (
    <View style={[styles.box, { padding: 12 * s, borderRadius: 14 * s, flex: 1 }]}>
      <Text style={{ color: "rgba(251,247,238,0.7)", fontSize: 12 * s, fontWeight: "600", textAlign: "center" }}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: big ? GOLD : IVORY, fontSize: (big ? 36 : 24) * s, fontWeight: "800", textAlign: "center" }}>
        {value}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, alignItems: "center" }}>
        {!data ? (
          functionId ? <ActivityIndicator color={c.primary} style={{ marginTop: 40 }} /> : null
        ) : (
          <>
            <View ref={card} collapsable={false} style={[styles.card, { width: cardW, height: cardW * 1.25, padding: 22 * s, borderRadius: 18 * s }]}>
              <View style={[styles.frame, { borderRadius: 14 * s }]} pointerEvents="none" />
              <Text style={{ textAlign: "center", fontSize: 22 * s }}>🙏</Text>
              <Text numberOfLines={2} adjustsFontSizeToFit style={{ color: IVORY, fontSize: 26 * s, fontWeight: "800", textAlign: "center" }}>
                {fn?.functionName || tx("Moi summary")}
              </Text>
              {!!fn?.funPersionNames && <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: GOLD, fontSize: 17 * s, fontWeight: "600", textAlign: "center" }}>{fn.funPersionNames}</Text>}
              <Text style={{ color: "rgba(251,247,238,0.75)", fontSize: 12 * s, textAlign: "center", marginBottom: 10 * s }}>{[day(fn?.functionDate), fn?.mahalName].filter(Boolean).join("  ·  ")}</Text>

              <View style={{ gap: 8 * s }}>
                {showAmounts && <Box label={tx("Total moi")} value={inr(data.total)} big />}
                <View style={{ flexDirection: "row", gap: 8 * s }}>
                  <Box label={tx("Guests")} value={data.guests.toLocaleString("en-IN")} />
                  <Box label={tx("Villages")} value={data.villages.toLocaleString("en-IN")} />
                </View>
                {showAmounts && data.online > 0 && (
                  <View style={{ flexDirection: "row", gap: 8 * s }}>
                    <Box label={tx("Cash")} value={inr(data.cash)} />
                    <Box label={tx("Online")} value={inr(data.online)} />
                  </View>
                )}
                {data.goldGrams > 0 && <Box label={tx("Gold")} value={`${data.goldGrams.toLocaleString("en-IN", { maximumFractionDigits: 3 })} g · ${data.goldGifts}`} />}
              </View>

              {data.topVillages.length > 0 && (
                <View style={{ marginTop: 12 * s }}>
                  <Text style={{ color: GOLD, fontWeight: "700", fontSize: 14 * s, marginBottom: 4 * s }}>{tx("Top villages")}</Text>
                  {data.topVillages.slice(0, Math.max(1, 5 - (showAmounts && data.online > 0 ? 2 : 0) - (data.goldGrams > 0 ? 2 : 0) + (showAmounts ? 0 : 1))).map((v, i) => (
                    <View key={v.village} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text numberOfLines={1} style={{ color: IVORY, fontSize: 14 * s, flex: 1 }}>{`${i + 1}. ${v.village}`}</Text>
                      <Text style={{ color: "rgba(251,247,238,0.8)", fontSize: 13 * s }}>{tx("{{n}} guests", { n: v.guests })}</Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={{ flex: 1 }} />
              <Text style={{ color: IVORY, textAlign: "center", fontSize: 13 * s, fontWeight: "600" }}>{tx("Thank you all for your blessings")}</Text>
              <Text style={{ color: GOLD, textAlign: "center", fontSize: 12 * s, fontWeight: "700", marginTop: 2 * s }}>DigiMoi · mysuccessai.in</Text>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, alignSelf: "stretch" }}>
              <Switch value={showAmounts} onValueChange={setShowAmounts} color={c.primary} accessibilityLabel={tx("Show amounts")} />
              <Text style={{ color: c.text, flex: 1 }}>{tx("Show amounts")}</Text>
            </View>
            <Button mode="contained" icon="share-variant" buttonColor="#16a34a" onPress={() => void share()} loading={busy} disabled={busy} style={{ alignSelf: "stretch", marginTop: 12, borderRadius: 12 }} contentStyle={{ height: 50 }}>
              {tx("Share")}
            </Button>
          </>
        )}
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: NAVY, overflow: "hidden" },
  frame: { ...StyleSheet.absoluteFillObject, margin: 8, borderWidth: 2, borderColor: GOLD },
  box: { backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: "rgba(212,168,58,0.45)" },
});
