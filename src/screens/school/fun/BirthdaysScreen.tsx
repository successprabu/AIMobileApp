import React, { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, IconButton, Text, TextInput } from "react-native-paper";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { schoolError } from "../../../api/school";
import { birthdays, funPhoto, sendWish, staffWishes, uploadFunPhoto, type Birthday, type PosterTemplate, type Wish } from "../../../api/schoolFun";
import { useSchoolAuth } from "../../../context/SchoolAuthContext";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Notice, PillButton } from "../../../components/ui/AuthUi";
import Sheet from "../../../components/ui/Sheet";
import { SCHOOL_GREEN, day, ui } from "../schoolUi";
import { ReactionBar, WishPoster, sharePoster, themeOf, useCatalog } from "./Poster";
import { TemplateRow } from "./Pickers";

const fill = (t: string, v: Record<string, string>) => t.replace(/\{(name|class|teacher|school)\}/g, (_, k: string) => v[k] ?? "");

/** Staff: today's and this week's birthdays; send a birthday card (template + photo); see parents' reactions. */
export default function BirthdaysScreen() {
  const { school } = useSchoolAuth();
  const sid = school?.user.schoolId ?? "";
  const { theme } = useAppTheme();
  const c = theme.colors;
  const cat = useCatalog();
  const [list, setList] = useState<Birthday[]>([]);
  const [sent, setSent] = useState<Wish[]>([]);
  const [photos, setPhotos] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [who, setWho] = useState<Birthday | null>(null);
  const [card, setCard] = useState({ template: "", theme: "party", sticker: "🎈", title: "HAPPY BIRTHDAY", text: "", footer: "Have a wonderful day! 🎉" });
  const [photo, setPhoto] = useState<{ uri: string; data: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [b, w] = await Promise.all([birthdays(sid), staffWishes(sid)]);
      setList(b.items);
      setSent(w);
      if (school) for (const x of w.slice(0, 20)) if (x.photo) void funPhoto(sid, x.photo, school.token).then((u) => setPhotos((m) => ({ ...m, [x.photo]: u })));
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not load birthdays.") });
    } finally {
      setLoading(false);
    }
  }, [sid, school]);
  useEffect(() => {
    void load();
  }, [load]);

  const vars = (b: Birthday | null) => ({ name: b?.name.split(" ")[0] ?? "", class: b ? `Class ${b.className}${b.section ? ` ${b.section}` : ""}` : "", teacher: school?.user.name ?? "", school: school?.schoolName ?? "" });
  const open = (b: Birthday) => {
    setWho(b);
    setPhoto(null);
    setCard((x) => ({ ...x, text: x.text || `Wishing you a wonderful year full of fun, friends and learning.\n— {teacher} & {class}` }));
  };
  const pick = (t: PosterTemplate) => setCard({ template: t.id, theme: t.theme, sticker: t.sticker, title: t.title, text: t.text, footer: t.footer ?? "" });
  const addPhoto = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const r = camera ? await ImagePicker.launchCameraAsync({ quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (r.canceled || !r.assets[0]) return;
    const small = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 700 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
    setPhoto({ uri: small.uri, data: `data:image/jpeg;base64,${small.base64}` });
  };
  const send = async () => {
    if (!who) return;
    setBusy(true);
    try {
      const fileId = photo ? await uploadFunPhoto(sid, photo.data) : "";
      const w = await sendWish(sid, { studentId: who.studentId, theme: card.theme, sticker: card.sticker, title: card.title, text: card.text, footer: card.footer, photo: fileId });
      if (fileId && photo) setPhotos((m) => ({ ...m, [fileId]: photo.uri }));
      setSent((l) => [w, ...l]);
      setList((l) => l.map((x) => (x.studentId === who.studentId ? { ...x, wished: true } : x)));
      setNote({ kind: "success", text: `🎉 Card sent to ${who.name}'s parents.` });
      setWho(null);
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not send.") });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  const v = vars(who);
  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {note ? <Notice kind={note.kind} text={note.text} /> : null}
      <Text style={[ui.label, { color: c.text, marginTop: 0 }]}>🎂 Birthdays this week</Text>
      {list.map((b) => (
        <View key={b.studentId} style={[styles.row, { backgroundColor: b.inDays === 0 ? "#fdf4ff" : c.surface, borderColor: b.inDays === 0 ? "#f0abfc" : c.border }]}>
          <Text style={{ fontSize: 30 }}>{b.inDays === 0 ? "🎂" : "🎈"}</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontWeight: "800" }}>{b.name}</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>
              Class {b.className} {b.section} · turns {b.age} · {b.inDays === 0 ? "TODAY 🎉" : b.inDays === 1 ? "tomorrow" : `in ${b.inDays} days`}
            </Text>
          </View>
          {b.wished ? <Text style={{ color: "#16a34a", fontWeight: "800" }}>✅ Wished</Text> : <PillButton label="Wish" icon="party-popper" color="#c026d3" onPress={() => open(b)} />}
        </View>
      ))}
      {!list.length ? <Text style={{ color: c.textMuted, textAlign: "center", marginVertical: 14 }}>No birthdays in the next 7 days. (Add dates of birth in Students.)</Text> : null}

      {sent.length ? <Text style={[ui.label, { color: c.text }]}>Sent cards</Text> : null}
      {sent.slice(0, 20).map((w) => (
        <View key={w.id} style={[styles.sent, { borderColor: c.border, backgroundColor: c.surface }]}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ color: c.text, fontWeight: "700", flex: 1 }}>
              {w.sticker} {w.studentName} · {day(w.at)}
            </Text>
            <IconButton icon="share-variant" size={18} iconColor={SCHOOL_GREEN} onPress={() => void sharePoster({ kind: "wish", theme: themeOf(cat, w.theme), school: w.schoolName, title: w.title, name: w.studentName, photo: w.photo ? photos[w.photo] : null, sticker: w.sticker, text: w.text, footer: w.footer }).catch(() => undefined)} />
          </View>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>From {w.from}</Text>
          {Object.keys(w.reactions).length ? <ReactionBar emojis={Object.keys(w.reactions)} counts={w.reactions} /> : <Text style={{ color: c.textMuted, fontSize: 12 }}>No reactions yet</Text>}
        </View>
      ))}

      <Sheet visible={!!who} title={`🎂 Card for ${who?.name ?? ""}`} onClose={() => setWho(null)}>
        {who ? (
          <>
            <TemplateRow kind="wish" cat={cat} picked={card.template} onPick={pick} />
            <WishPoster theme={themeOf(cat, card.theme)} school={school?.schoolName} title={fill(card.title, v)} name={who.name} photo={photo?.uri} sticker={card.sticker} text={fill(card.text, v)} footer={fill(card.footer, v)} />
            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              <PillButton label={photo ? "Change photo" : "Child's photo"} icon="camera" variant="soft" color={SCHOOL_GREEN} onPress={() => void addPhoto(true)} style={{ flex: 1 }} />
              <PillButton label="Gallery" icon="image" variant="soft" color={SCHOOL_GREEN} onPress={() => void addPhoto(false)} style={{ flex: 1 }} />
            </View>
            {photo ? (
              <Pressable onPress={() => setPhoto(null)}>
                <Text style={{ color: c.danger, marginTop: 6, fontWeight: "700" }}>Remove photo</Text>
              </Pressable>
            ) : null}
            <TextInput mode="outlined" label="Message" value={card.text} onChangeText={(t) => setCard({ ...card, text: t })} multiline maxLength={1000} style={{ marginTop: 10 }} activeOutlineColor={SCHOOL_GREEN} />
            <Text style={{ color: c.textMuted, fontSize: 11, marginTop: 4 }}>{"{name} {class} {teacher} {school} are filled in automatically."}</Text>
            <PillButton label="Send to parents" icon="send" color="#c026d3" onPress={() => void send()} loading={busy} disabled={busy} style={{ marginTop: 12 }} />
          </>
        ) : null}
      </Sheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 16, padding: 12, marginBottom: 8 },
  sent: { borderWidth: 1, borderRadius: 14, padding: 10, marginBottom: 8 },
});
