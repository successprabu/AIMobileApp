import React, { useCallback, useLayoutEffect, useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { Button, Checkbox, Text } from "react-native-paper";
import * as Contacts from "expo-contacts";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import type { MainStackParamList } from "../../navigation/types";
import { liveContacts, liveList, type LiveItem } from "../../api/live";
import { sha256, tenDigits } from "../../utils/sha256";

export const MAX_AT_ONCE = 4;
const since = (d: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

/** Live videos of people related to you; tick up to 4 to watch together. Owners can go live from here. */
export default function LiveScreen() {
  const tx = useTx();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const [items, setItems] = useState<LiveItem[] | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const canStream = user?.userType === "AU" || user?.userType === "MU";

  useLayoutEffect(() => navigation.setOptions({ title: tx("Live videos") }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await liveList();
    setItems(r.ok && r.data ? r.data.items : []);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => void load(), 15000);
      return () => clearInterval(t);
    }, [load])
  );

  const toggle = (id: number) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_AT_ONCE ? p : [...p, id]));

  const watch = (ids: number[]) => {
    const go = () => navigation.navigate("LiveWatch", { ids });
    if (ids.length >= 3) Alert.alert(tx("Watch together"), tx("Watching 4 videos uses a lot of mobile data (about 2–3 GB an hour). Continue?"), [{ text: tx("Cancel"), style: "cancel" }, { text: tx("Watch together"), onPress: go }]);
    else go();
  };

  // Phone contacts → SHA-256 of each 10-digit number, made on this phone; names are never sent.
  const matchContacts = () =>
    Alert.alert(tx("Match my phone contacts"), tx("To show live videos of people you know first, numbers in your contacts are turned into a secret code on this phone and only that code is sent. Names are never sent."), [
      { text: tx("Cancel"), style: "cancel" },
      {
        text: "OK",
        onPress: async () => {
          const perm = await Contacts.requestPermissionsAsync();
          if (perm.status !== "granted") return;
          setBusy(true);
          try {
            const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
            const nums = new Set<string>();
            for (const ct of data) for (const p of ct.phoneNumbers ?? []) {
              const t = tenDigits(p.number ?? p.digits ?? "");
              if (t) nums.add(t);
              if (nums.size >= 5000) break;
            }
            const r = await liveContacts(Array.from(nums, (n) => sha256(n)));
            Alert.alert(tx("Live videos"), tx(r.message));
            void load();
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <FlatList
        data={items ?? []}
        keyExtractor={(x) => String(x.id)}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={items === null} onRefresh={() => void load()} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 6 }}>
            <Text style={{ color: c.textMuted }}>
              {tx("Live videos of people you know: your contacts, your moi records, Mahal bookings and your district. Watch one, or up to 4 together.")}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {canStream ? (
                <Button mode="contained" buttonColor="#dc2626" icon="video" onPress={() => navigation.navigate("GoLive")}>{tx("Go live")}</Button>
              ) : null}
              <Button mode="outlined" icon="account-search" loading={busy} disabled={busy} onPress={matchContacts}>{tx("Match my phone contacts")}</Button>
            </View>
          </View>
        }
        ListEmptyComponent={
          items ? <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 24 }}>{tx("No one you know is live right now. When someone goes live, it shows here.")}</Text> : null
        }
        renderItem={({ item: v }) => {
          const on = picked.includes(v.id);
          return (
            <Pressable onPress={() => watch([v.id])} style={[styles.card, { backgroundColor: c.card, borderColor: on ? c.primary : c.border }]}>
              <View style={[styles.avatar, { backgroundColor: v.status === "live" ? "#dc2626" : "#94a3b8" }]}>
                <Text style={{ color: "#fff", fontWeight: "900" }}>{(v.name || "?")[0]}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.text, fontWeight: "800" }} numberOfLines={1}>{v.title}</Text>
                <Text style={{ color: c.textMuted, fontSize: 13 }} numberOfLines={1}>{v.name}{v.place ? ` · ${v.place}` : ""}</Text>
                <Text style={{ color: v.status === "live" ? "#dc2626" : c.textMuted, fontSize: 12, fontWeight: "700" }}>
                  {v.status === "live" ? `🔴 ${tx("LIVE")} · ${since(v.since)}` : tx("Starting")} · 👁 {v.viewers} · {tx(v.reason)}
                  {v.reports > 0 ? ` · ⚠️ ${tx("{{n}} reports", { n: v.reports })}` : ""}
                </Text>
              </View>
              <Checkbox status={on ? "checked" : "unchecked"} disabled={!on && picked.length >= MAX_AT_ONCE} onPress={() => toggle(v.id)} />
            </Pressable>
          );
        }}
      />
      {picked.length > 0 ? (
        <View style={styles.bar}>
          <Button mode="contained" icon="view-grid" onPress={() => { watch(picked); setPicked([]); }} style={{ borderRadius: 14 }}>
            {tx("Watch {{n}} together", { n: picked.length })}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  bar: { position: "absolute", left: 16, right: 16, bottom: 24 },
});
