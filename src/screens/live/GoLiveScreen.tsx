import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { Alert, Linking, PermissionsAndroid, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Button, Text, TextInput } from "react-native-paper";
import { WebView } from "react-native-webview";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import type { MainStackParamList } from "../../navigation/types";
import { liveBeat, liveBuyHours, liveEnd, liveHours, liveMine, liveOnAir, liveStart, type LiveHours, type MyLive } from "../../api/live";

const left = (m: number) => `${Math.floor(Math.max(0, m) / 60)} h ${Math.max(0, m) % 60} min`;

/**
 * Going live (DigiMoi and Mahal owners): a title, then the 100ms camera page inside the app. The page asks for the
 * camera and microphone; "Go live" there (or here) puts the video on air. Live hours are bought here.
 */
export default function GoLiveScreen() {
  const tx = useTx();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const [hours, setHours] = useState<LiveHours | null>(null);
  const [mine, setMine] = useState<MyLive | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState("");
  const [camOk, setCamOk] = useState(Platform.OS !== "android");

  useLayoutEffect(() => navigation.setOptions({ title: tx("Go live") }), [navigation, tx]);

  const load = useCallback(async () => {
    const [h, m] = await Promise.all([liveHours(), liveMine()]);
    if (h.ok && h.data) setHours(h.data);
    if (m.ok) setMine(m.data ?? null);
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  // The camera page needs the camera and microphone permissions on Android before it opens.
  useEffect(() => {
    if (!mine?.broadcastUrl || camOk || Platform.OS !== "android") return;
    void PermissionsAndroid.requestMultiple([PermissionsAndroid.PERMISSIONS.CAMERA, PermissionsAndroid.PERMISSIONS.RECORD_AUDIO]).then((r) =>
      setCamOk(Object.values(r).every((v) => v === PermissionsAndroid.RESULTS.GRANTED))
    );
  }, [mine?.broadcastUrl, camOk]);

  // While this screen is open: keeps the live video going and refreshes its status.
  useEffect(() => {
    if (!mine?.id) return;
    const t = setInterval(async () => {
      const r = await liveBeat(mine.id);
      if (!r.ok || !r.data) return;
      if (r.data.status === "ended") {
        setMine(null);
        Alert.alert(tx("Live videos"), tx("This live video has ended."));
        void load();
      } else setMine(r.data);
    }, 20000);
    return () => clearInterval(t);
  }, [mine?.id, load, tx]);

  const buy = () =>
    Alert.alert(tx("Buy live hours"), tx("₹{{n}} per live hour. Only the minutes you are on air are used; what is left stays for next time.", { n: hours?.pricePerHour ?? "" }), [
      ...(hours?.packs ?? []).slice(0, 3).map((p) => ({
        text: tx("{{h}} hours · ₹{{a}}", { h: p.hours, a: p.amount.toLocaleString("en-IN") }),
        onPress: async () => {
          const r = await liveBuyHours(p.hours);
          if (r.ok && r.data) void Linking.openURL(r.data.payUrl);
          else Alert.alert(tx("Buy live hours"), tx(r.message));
        },
      })),
      { text: tx("Cancel"), style: "cancel" as const },
    ]);

  const start = async () => {
    setBusy("start");
    const r = await liveStart(title.trim());
    setBusy("");
    if (r.ok && r.data) return setMine(r.data);
    if (r.data?.code === "live_hours") return buy();
    Alert.alert(tx("Go live"), tx(r.message));
  };
  const onAir = async () => {
    if (!mine) return;
    setBusy("air");
    const r = await liveOnAir(mine.id);
    setBusy("");
    if (r.ok && r.data) setMine(r.data);
    Alert.alert(tx("Go live"), tx(r.message));
  };
  const end = () =>
    Alert.alert(tx("End your live video?"), undefined, [
      { text: tx("Cancel"), style: "cancel" },
      {
        text: tx("End live video"),
        style: "destructive",
        onPress: async () => {
          if (!mine) return;
          const r = await liveEnd(mine.id);
          Alert.alert(tx("Live videos"), tx(r.message));
          setMine(null);
          void load();
        },
      },
    ]);

  const minutes = mine?.minutesLeft ?? hours?.minutesLeft ?? 0;
  if (mine?.broadcastUrl) {
    return (
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <View style={[styles.top, { backgroundColor: mine.status === "live" ? "#dc2626" : "#334155" }]}>
          <Text style={{ color: "#fff", fontWeight: "800", flex: 1 }} numberOfLines={1}>
            {mine.status === "live" ? `🔴 ${tx("You are live. {{n}} watching now.", { n: mine.viewers })}` : tx("Allow the camera and microphone below, join, then press Go live (on the camera screen or here).")}
          </Text>
          <Text style={{ color: "#fff", fontSize: 12 }}>⏱ {left(minutes)}</Text>
        </View>
        {camOk ? (
          <WebView
            source={{ uri: mine.broadcastUrl }}
            style={{ flex: 1 }}
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mediaCapturePermissionGrantType="grant"
          />
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <View style={[styles.actions, { backgroundColor: c.background }]}>
          {mine.status !== "live" ? (
            <Button mode="contained" buttonColor="#dc2626" loading={busy === "air"} disabled={!!busy} onPress={() => void onAir()} style={{ flex: 1 }}>{tx("Go live")}</Button>
          ) : null}
          <Button mode="outlined" icon="open-in-new" onPress={() => void Linking.openURL(mine.broadcastUrl!)} style={{ flex: 1 }}>{tx("Open camera in browser")}</Button>
          <Button mode="outlined" textColor="#dc2626" onPress={end} style={{ flex: 1 }}>{tx("End live video")}</Button>
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={[styles.card, { backgroundColor: c.card }]}>
        <Text style={{ color: c.text, fontWeight: "900", fontSize: 18 }}>⏱ {left(minutes)}</Text>
        <Text style={{ color: c.textMuted }}>{tx("₹{{n}} per live hour. Only the minutes you are on air are used; what is left stays for next time.", { n: hours?.pricePerHour ?? "" })}</Text>
        <Button mode="outlined" onPress={buy} style={{ marginTop: 8, borderRadius: 12 }}>{tx("Buy live hours")}</Button>
      </View>
      {hours && !hours.ready ? <Text style={{ color: c.textMuted }}>{tx("Live video is being set up. You can go live soon.")}</Text> : null}
      <TextInput mode="outlined" label={tx("Title")} placeholder={tx("Arun–Kavi wedding, Madurai")} value={title} onChangeText={setTitle} maxLength={150} />
      <Button mode="contained" icon="video" buttonColor="#dc2626" loading={busy === "start"} disabled={!!busy || title.trim().length < 3 || !hours?.ready}
        onPress={() => void start()} style={{ borderRadius: 14 }} contentStyle={{ paddingVertical: 6 }}>
        {tx("Start")}
      </Button>
      <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("Live videos of people you know: your contacts, your moi records, Mahal bookings and your district. Watch one, or up to 4 together.")}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  actions: { flexDirection: "row", gap: 8, padding: 10, flexWrap: "wrap" },
  card: { borderRadius: 16, padding: 16, gap: 4 },
});
