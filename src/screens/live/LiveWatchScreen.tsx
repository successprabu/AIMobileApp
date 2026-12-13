import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { IconButton, Text } from "react-native-paper";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import type { MainStackParamList } from "../../navigation/types";
import { liveActivity, liveComment, liveDeleteComment, liveEnd, liveReact, liveReport, type LiveActivity } from "../../api/live";
import LivePlayer from "./LivePlayer";

const REACTIONS = [
  { kind: "like", emoji: "👍" },
  { kind: "love", emoji: "❤️" },
  { kind: "pray", emoji: "🙏" },
];

/** Watching 1 to 4 live videos: a grid of players (tap one for its sound and comments), reactions and comments. */
export default function LiveWatchScreen() {
  const tx = useTx();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { params } = useRoute<RouteProp<MainStackParamList, "LiveWatch">>();
  const [ids, setIds] = useState<number[]>(params.ids.slice(0, 4));
  const [acts, setActs] = useState<Record<number, LiveActivity | undefined>>({});
  const [sel, setSel] = useState<number>(params.ids[0]);
  const [text, setText] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: tx("Live videos") }), [navigation, tx]);

  const load = useCallback(async () => {
    const rows = await Promise.all(ids.map(async (id) => [id, await liveActivity(id)] as const));
    setActs((a) => {
      const next = { ...a };
      for (const [id, r] of rows) if (r.ok && r.data) next[id] = r.data;
      return next;
    });
  }, [ids]);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 4000);
    return () => clearInterval(t);
  }, [load]);

  const put = (r: { ok: boolean; message: string; data?: LiveActivity | null }) => {
    if (r.ok && r.data) setActs((a) => ({ ...a, [r.data!.id]: r.data! }));
    else if (!r.ok) Alert.alert(tx("Live videos"), tx(r.message));
  };

  const a = acts[sel];
  const one = ids.length === 1;
  const send = async () => {
    if (!text.trim()) return;
    const r = await liveComment(sel, text.trim());
    put(r);
    if (r.ok) setText("");
  };
  const more = () =>
    Alert.alert(a?.title ?? "", undefined, [
      { text: tx("Report this video"), onPress: async () => { const r = await liveReport(sel); Alert.alert(tx("Live videos"), tx(r.message)); } },
      ...(a?.canEnd && a.status !== "ended"
        ? [{ text: tx("End live video"), style: "destructive" as const, onPress: async () => { const r = await liveEnd(sel); Alert.alert(tx("Live videos"), tx(r.message)); void load(); } }]
        : []),
      { text: tx("Cancel"), style: "cancel" as const },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.grid}>
        {ids.map((id) => {
          const x = acts[id];
          return (
            <Pressable key={id} onPress={() => setSel(id)} style={[one ? styles.full : styles.half, { borderColor: sel === id && !one ? "#dc2626" : "transparent" }]}>
              {x?.status === "live" && x.playbackUrl ? (
                <LivePlayer url={x.playbackUrl} muted={sel !== id} style={StyleSheet.absoluteFill} />
              ) : (
                <View style={[StyleSheet.absoluteFill, styles.wait]}>
                  <Text style={{ color: "#fff", textAlign: "center" }}>{x?.status === "ended" ? tx("This live video has ended.") : tx("Starting soon…")}</Text>
                </View>
              )}
              <View style={styles.badges}>
                {x?.status === "live" ? <Text style={styles.live}>{tx("LIVE")}</Text> : null}
                <Text style={styles.count}>👁 {x?.viewers ?? 0}{sel === id ? "  🔊" : ""}</Text>
              </View>
              {!one ? (
                <IconButton icon="close" size={16} iconColor="#fff" style={styles.close} onPress={() => { const rest = ids.filter((i) => i !== id); if (!rest.length) navigation.goBack(); else { setIds(rest); if (sel === id) setSel(rest[0]); } }} />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {a ? (
        <View style={{ flex: 1, padding: 12, gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: "800" }} numberOfLines={1}>{a.title}</Text>
              <Text style={{ color: c.textMuted, fontSize: 12 }} numberOfLines={1}>{a.name}{a.place ? ` · ${a.place}` : ""} · {tx(a.reason)}</Text>
            </View>
            <IconButton icon="dots-vertical" onPress={more} />
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {REACTIONS.map((r) => (
              <Pressable key={r.kind} onPress={async () => put(await liveReact(sel, r.kind))}
                style={[styles.react, { borderColor: a.myReaction === r.kind ? c.primary : c.border, backgroundColor: a.myReaction === r.kind ? `${c.primary}22` : c.card }]}>
                <Text style={{ color: c.text }}>{r.emoji} {a.reactions?.[r.kind] ?? 0}</Text>
              </Pressable>
            ))}
          </View>
          <FlatList
            style={{ flex: 1, backgroundColor: c.card, borderRadius: 12 }}
            contentContainerStyle={{ padding: 10, gap: 4 }}
            data={a.comments}
            keyExtractor={(x) => String(x.id)}
            ListEmptyComponent={<Text style={{ color: c.textMuted }}>{tx("No comments yet. Say something nice!")}</Text>}
            renderItem={({ item }) => (
              <Pressable onLongPress={item.canDelete ? async () => put(await liveDeleteComment(item.id)) : undefined}>
                <Text style={{ color: c.text }}><Text style={{ fontWeight: "800" }}>{item.name}</Text> {item.text}</Text>
              </Pressable>
            )}
          />
          {a.status !== "ended" ? (
            <View style={[styles.input, { borderColor: c.border, backgroundColor: c.card }]}>
              <TextInput value={text} onChangeText={setText} placeholder={tx("Write a comment")} placeholderTextColor={c.textMuted} maxLength={300}
                style={{ flex: 1, color: c.text, paddingHorizontal: 12 }} onSubmitEditing={() => void send()} returnKeyType="send" />
              <IconButton icon="send" iconColor={c.primary} onPress={() => void send()} />
            </View>
          ) : null}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", backgroundColor: "#000" },
  full: { width: "100%", aspectRatio: 16 / 9, borderWidth: 2 },
  half: { width: "50%", aspectRatio: 16 / 9, borderWidth: 2 },
  wait: { alignItems: "center", justifyContent: "center", backgroundColor: "#111", padding: 8 },
  badges: { position: "absolute", top: 6, left: 6, flexDirection: "row", gap: 6 },
  live: { backgroundColor: "#dc2626", color: "#fff", fontWeight: "900", fontSize: 11, paddingHorizontal: 6, borderRadius: 4, overflow: "hidden" },
  count: { backgroundColor: "rgba(0,0,0,.55)", color: "#fff", fontSize: 11, paddingHorizontal: 6, borderRadius: 4, overflow: "hidden" },
  close: { position: "absolute", top: -4, right: -4, margin: 0 },
  react: { borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  input: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 24 },
});
