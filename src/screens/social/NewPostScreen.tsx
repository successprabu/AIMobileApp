import React, { useEffect, useLayoutEffect, useState } from "react";
import { Image, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Button, IconButton, ProgressBar, Snackbar, Text, TextInput } from "react-native-paper";
import { useNavigation } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { createPost } from "../../api/social";

const MAX_PHOTOS = 4;
const RULES_KEY = "community-rules-agreed";

type Picked = { key: string; full: string; thumb: string };

/** Shrinks a photo on the phone: up to 1600px and a 480px copy for the feed, JPEG. */
async function shrink(asset: ImagePicker.ImagePickerAsset): Promise<Picked> {
  const landscape = (asset.width ?? 0) >= (asset.height ?? 0);
  const size = (max: number) => (landscape ? { width: Math.min(max, asset.width || max) } : { height: Math.min(max, asset.height || max) });
  const full = await ImageManipulator.manipulateAsync(asset.uri, [{ resize: size(1600) }], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });
  const thumb = await ImageManipulator.manipulateAsync(asset.uri, [{ resize: size(720) }], { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG });
  return { key: `${Date.now()}-${Math.random()}`, full: full.uri, thumb: thumb.uri };
}

/** New post: text and up to 4 photos from the camera or the gallery. The community rules are agreed once. */
export default function NewPostScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const navigation = useNavigation();
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [rules, setRules] = useState(false);

  useLayoutEffect(() => navigation.setOptions({ title: tx("New post") }), [navigation, tx]);
  useEffect(() => {
    void AsyncStorage.getItem(RULES_KEY).then((v) => setRules(v !== "1"));
  }, []);

  const add = async (camera: boolean) => {
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return setMessage(tx("You can add up to 4 photos."));
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setMessage(camera ? tx("Allow the camera to take a photo.") : tx("Allow photos to add a picture."));
    const res = camera
      ? await ImagePicker.launchCameraAsync({ quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: room, quality: 1 });
    if (res.canceled || !res.assets?.length) return;
    setBusy(true);
    try {
      const shrunk: Picked[] = [];
      for (const a of res.assets.slice(0, room)) shrunk.push(await shrink(a));
      setPhotos((cur) => [...cur, ...shrunk].slice(0, MAX_PHOTOS));
    } catch {
      setMessage(tx("Could not read that photo."));
    } finally {
      setBusy(false);
    }
  };

  const post = async () => {
    if (!text.trim() && photos.length === 0) return setMessage(tx("Write something or add a photo."));
    setBusy(true);
    setProgress(0);
    const r = await createPost(text, photos, setProgress);
    setBusy(false);
    if (r.ok) navigation.goBack();
    else setMessage(r.message);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <TextInput
          mode="outlined"
          placeholder={tx("What would you like to share?")}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={2000}
          style={{ minHeight: 140 }}
          autoFocus
        />
        <Text style={{ color: c.textMuted, fontSize: 12, textAlign: "right", marginTop: 4 }}>{text.length}/2000</Text>

        {photos.length > 0 ? (
          <View style={styles.grid}>
            {photos.map((p) => (
              <View key={p.key}>
                <Image source={{ uri: p.thumb }} style={styles.thumb} />
                <IconButton
                  icon="close"
                  size={16}
                  mode="contained"
                  onPress={() => setPhotos((cur) => cur.filter((x) => x.key !== p.key))}
                  style={styles.remove}
                  accessibilityLabel={tx("Remove")}
                />
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
          <Button mode="outlined" icon="camera" onPress={() => void add(true)} disabled={busy || photos.length >= MAX_PHOTOS} style={{ flex: 1 }}>
            {tx("Camera")}
          </Button>
          <Button mode="outlined" icon="image-multiple" onPress={() => void add(false)} disabled={busy || photos.length >= MAX_PHOTOS} style={{ flex: 1 }}>
            {tx("Gallery")}
          </Button>
        </View>
        <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 6 }}>{tx("Up to 4 photos.")}</Text>

        {busy && progress > 0 ? <ProgressBar progress={progress / 100} style={{ marginTop: 16 }} /> : null}
        <Button mode="contained" icon="send" onPress={() => void post()} loading={busy} disabled={busy} style={{ marginTop: 18, borderRadius: 12 }} contentStyle={{ height: 50 }}>
          {tx("Post")}
        </Button>
      </ScrollView>

      <Modal visible={rules} transparent animationType="fade" onRequestClose={() => navigation.goBack()}>
        <View style={styles.backdrop}>
          <View style={[styles.rules, { backgroundColor: c.card }]}>
            <Text style={{ color: c.text, fontWeight: "800", fontSize: 18, marginBottom: 8 }}>{tx("Community rules")}</Text>
            {[
              tx("Everyone using the MySuccess app can see your posts and comments."),
              tx("Be kind. No abuse, hate, adult content or anything unsafe."),
              tx("Share only photos you are allowed to share. Do not post other people's private details."),
              tx("No spam or selling. Posts reported by several people are hidden and reviewed by our team."),
              tx("You can report a post and block anyone at any time."),
            ].map((r) => (
              <Text key={r} style={{ color: c.text, marginBottom: 6, lineHeight: 20 }}>• {r}</Text>
            ))}
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
              <Button onPress={() => navigation.goBack()}>{tx("Cancel")}</Button>
              <Button
                mode="contained"
                onPress={() => {
                  void AsyncStorage.setItem(RULES_KEY, "1");
                  setRules(false);
                }}
              >
                {tx("I agree")}
              </Button>
            </View>
          </View>
        </View>
      </Modal>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  thumb: { width: 100, height: 100, borderRadius: 12 },
  remove: { position: "absolute", top: -6, right: -6, margin: 0 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 },
  rules: { borderRadius: 18, padding: 20 },
});
