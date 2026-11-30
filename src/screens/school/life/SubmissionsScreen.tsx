import React, { useCallback, useEffect, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, TextInput } from "react-native-paper";
import { useRoute, type RouteProp } from "@react-navigation/native";
import * as Sharing from "expo-sharing";
import { schoolError } from "../../../api/school";
import { lifePhoto, markSeen, staffSubmissions, type Submission } from "../../../api/schoolLife";
import { useSchoolAuth } from "../../../context/SchoolAuthContext";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Notice, PillButton } from "../../../components/ui/AuthUi";
import { Chips, SCHOOL_GREEN, day, ui } from "../schoolUi";

/** Staff: photos of finished homework sent by parents; mark each one seen (with a comment). */
export default function SubmissionsScreen() {
  const route = useRoute<RouteProp<{ SchoolSubmissions: { circularId?: string; title?: string } | undefined }, "SchoolSubmissions">>();
  const circularId = route.params?.circularId;
  const { school } = useSchoolAuth();
  const sid = school?.user.schoolId ?? "";
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [items, setItems] = useState<Submission[]>([]);
  const [photos, setPhotos] = useState<Record<string, string | null>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"To check" | "Seen">("To check");
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await staffSubmissions(sid, circularId));
    } catch (e) {
      setError(schoolError(e, "Could not load homework photos."));
    } finally {
      setLoading(false);
    }
  }, [sid, circularId]);
  useEffect(() => {
    void load();
  }, [load]);

  const shown = items.filter((x) => (tab === "Seen" ? !!x.seenAt : !x.seenAt));
  useEffect(() => {
    if (!school) return;
    for (const x of shown.slice(0, 40)) {
      if (photos[x.fileId] !== undefined) continue;
      setPhotos((p) => ({ ...p, [x.fileId]: null }));
      void lifePhoto(sid, x.fileId, school.token).then((u) => setPhotos((p) => ({ ...p, [x.fileId]: u })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.length, tab, school, sid]);

  const seen = async (x: Submission) => {
    setBusy(x.id);
    try {
      const item = await markSeen(sid, x.id, comments[x.id] ?? "");
      setItems((l) => l.map((y) => (y.id === item.id ? item : y)));
    } catch (e) {
      setError(schoolError(e, "Could not save."));
    } finally {
      setBusy("");
    }
  };

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {error ? <Notice kind="error" text={error} /> : null}
      {route.params?.title ? <Text style={{ color: c.text, fontWeight: "800", fontSize: 16, marginBottom: 6 }}>📚 {route.params.title}</Text> : null}
      <Chips<"To check" | "Seen"> items={["To check", "Seen"]} value={tab} onChange={setTab} label={(t) => `${t} (${items.filter((x) => (t === "Seen" ? !!x.seenAt : !x.seenAt)).length})`} color={SCHOOL_GREEN} />
      <View style={{ height: 10 }} />
      {shown.map((x) => (
        <View key={x.id} style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Pressable onPress={() => photos[x.fileId] && void Sharing.shareAsync(photos[x.fileId]!)}>
            {photos[x.fileId] ? <Image source={{ uri: photos[x.fileId]! }} style={styles.photo} resizeMode="cover" /> : <View style={[styles.photo, styles.ph]}><ActivityIndicator color={SCHOOL_GREEN} /></View>}
          </Pressable>
          <Text style={{ color: c.text, fontWeight: "800", marginTop: 6 }}>
            {x.studentName} <Text style={{ color: c.textMuted, fontWeight: "400" }}>· {x.className} {x.section}</Text>
          </Text>
          {!circularId ? <Text style={{ color: c.text }}>📚 {x.title}</Text> : null}
          <Text style={{ color: c.textMuted, fontSize: 12 }}>Sent {day(x.submittedAt)}{x.note ? ` · “${x.note}”` : ""}</Text>
          {x.seenAt ? (
            <Text style={{ color: "#15803d", marginTop: 4 }}>
              ✅ Seen by {x.seenBy}
              {x.comment ? ` · ${x.comment}` : ""}
            </Text>
          ) : (
            <>
              <TextInput mode="outlined" dense label="Comment for the parent (optional)" value={comments[x.id] ?? ""} onChangeText={(v) => setComments((m) => ({ ...m, [x.id]: v }))} maxLength={300} style={{ marginTop: 8 }} activeOutlineColor={SCHOOL_GREEN} />
              <View style={{ flexDirection: "row", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                {["Good work 👍", "Excellent ⭐", "Please redo"].map((t) => (
                  <Pressable key={t} onPress={() => setComments((m) => ({ ...m, [x.id]: t }))} style={[ui.chip, { borderColor: c.border }]}>
                    <Text style={{ color: c.text, fontSize: 12 }}>{t}</Text>
                  </Pressable>
                ))}
              </View>
              <PillButton label="Mark seen" icon="check" color={SCHOOL_GREEN} onPress={() => void seen(x)} loading={busy === x.id} disabled={!!busy} style={{ marginTop: 8 }} />
            </>
          )}
        </View>
      ))}
      {!shown.length ? <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 20 }}>{tab === "To check" ? "🎉 Nothing to check." : "No photos yet."}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 10, marginBottom: 12 },
  photo: { width: "100%", height: 260, borderRadius: 12, backgroundColor: "#f1f5f9" },
  ph: { alignItems: "center", justifyContent: "center" },
});
