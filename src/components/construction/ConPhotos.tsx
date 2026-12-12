import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Button, IconButton, Text } from "react-native-paper";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { deletePhoto, getPhotos, photoSource, type ConPhoto, type PhotoEntity } from "../../api/construction";
import { pendingPhotos, savePhoto, watchConQueue } from "../../construction/conQueue";
import { CON } from "./ConUi";

/** Shrinks a photo on the phone: up to 1600px (and a 480px copy for lists), JPEG. */
async function shrink(asset: ImagePicker.ImagePickerAsset) {
  const landscape = (asset.width ?? 0) >= (asset.height ?? 0);
  const size = (max: number) => (landscape ? { width: Math.min(max, asset.width || max) } : { height: Math.min(max, asset.height || max) });
  const full = await ImageManipulator.manipulateAsync(asset.uri, [{ resize: size(1600) }], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });
  const thumb = await ImageManipulator.manipulateAsync(asset.uri, [{ resize: size(480) }], { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG });
  return { full: full.uri, thumb: thumb.uri };
}

type Shown = { key: string; source: { uri: string; headers?: Record<string, string> }; full: { uri: string; headers?: Record<string, string> }; waiting?: boolean; id?: number; mine?: boolean; caption?: string | null };

/**
 * Site photos for one project day (or one task / issue): 📸 camera or 🖼️ gallery. Taken offline, they wait on the
 * phone (⏳) and go up with the rest of the day's entries.
 */
export default function ConPhotos({ projectId, date, entity = "Site", entityId, title, onMessage }: {
  projectId: number;
  date: string;
  entity?: PhotoEntity;
  entityId?: number;
  title?: string;
  onMessage: (m: string) => void;
}) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const token = user?.token as string | undefined;
  const me = String(user?.primary_phone ?? "");
  const isAdmin = user?.userType === "CU";
  const [saved, setSaved] = useState<ConPhoto[] | null>(null);
  const [waiting, setWaiting] = useState<Shown[]>([]);
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState<Shown | null>(null);

  // Task and material photos belong to their item; attendance photos to their day; other photos to the day.
  const match = entity === "Task" || entity === "Material" ? { entity, entityId } : entity === "Attendance" ? { date, entity } : { date };

  const load = useCallback(async () => {
    const r = await getPhotos(projectId, entity === "Task" || entity === "Material" ? { entity, entityId } : entity === "Attendance" ? { date, entity } : { date });
    setSaved(r.ok ? r.data ?? [] : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, date, entity, entityId]);

  const loadWaiting = useCallback(async () => {
    const list = await pendingPhotos(projectId, match);
    setWaiting(list.map((p) => ({ key: p.id, source: { uri: p.thumb ?? p.full }, full: { uri: p.full }, waiting: true, caption: p.error })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, date, entity, entityId]);

  useEffect(() => {
    void load();
    void loadWaiting();
  }, [load, loadWaiting]);

  // When waiting photos go up, show them from the server.
  useEffect(() => {
    let count = -1;
    return watchConQueue((items) => {
      const n = items.filter((i) => i.op === "photo" && i.projectId === projectId).length;
      if (count !== -1 && n < count) void load();
      count = n;
      void loadWaiting();
    });
  }, [projectId, load, loadWaiting]);

  const add = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return onMessage(tx(camera ? "Allow the camera to take site photos." : "Allow photos to add site pictures."));
    const res = camera
      ? await ImagePicker.launchCameraAsync({ quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: 10, quality: 1 });
    if (res.canceled || !res.assets?.length) return;
    let ok = 0;
    for (const [i, a] of res.assets.entries()) {
      setBusy(res.assets.length > 1 ? `${tx("Adding photo")} ${i + 1}/${res.assets.length}…` : `${tx("Adding photo")}…`);
      try {
        const small = await shrink(a);
        const r = await savePhoto({ projectId, entity, entityId, date, ...small }, `📸 ${tx(title ?? "Site photo")}`);
        if (!r.ok) {
          onMessage(tx(r.message));
          break;
        }
        ok++;
      } catch {
        onMessage(tx("This photo could not be added."));
      }
    }
    setBusy("");
    if (ok) onMessage(ok > 1 ? `📸 ${ok} ${tx("photos added")}` : `📸 ${tx("Photo added")}`);
    void load();
    void loadWaiting();
  };

  const remove = (s: Shown) =>
    s.id &&
    Alert.alert(tx("Remove this photo?"), "", [
      { text: tx("Cancel"), style: "cancel" },
      {
        text: tx("Remove"), style: "destructive",
        onPress: async () => {
          const r = await deletePhoto(s.id!);
          onMessage(tx(r.message));
          setOpen(null);
          if (r.ok) void load();
        },
      },
    ]);

  const shown: Shown[] = [
    ...waiting,
    ...(saved ?? []).map((p) => ({
      key: String(p.id), id: p.id, caption: p.caption, mine: isAdmin || p.createdBy === me,
      source: photoSource(p.id, token, true), full: photoSource(p.id, token, false),
    })),
  ];

  return (
    <View>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
        <Button mode="contained-tonal" icon="camera" onPress={() => void add(true)} disabled={!!busy} style={{ flex: 1 }}>{tx("Camera")}</Button>
        <Button mode="contained-tonal" icon="image-multiple" onPress={() => void add(false)} disabled={!!busy} style={{ flex: 1 }}>{tx("Gallery")}</Button>
      </View>
      {!!busy && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <ActivityIndicator size="small" color={CON.accent} />
          <Text style={{ color: c.textMuted }}>{busy}</Text>
        </View>
      )}
      {saved === null ? (
        <ActivityIndicator color={CON.accent} />
      ) : shown.length === 0 ? (
        <Text style={{ color: c.textMuted, textAlign: "center", paddingVertical: 8 }}>📷 {tx("No photos yet. A photo says more than a page of notes!")}</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {shown.map((s) => (
            <Pressable key={s.key} onPress={() => setOpen(s)} onLongPress={() => s.mine && remove(s)} accessibilityRole="imagebutton" accessibilityLabel={tx("Open photo")}>
              <Image source={s.source} style={[styles.thumb, { backgroundColor: c.border }]} />
              {s.waiting && (
                <View style={[styles.badge, { backgroundColor: s.caption ? CON.red : CON.amber }]}>
                  <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{s.caption ? "!" : "⏳"}</Text>
                </View>
              )}
            </Pressable>
          ))}
        </ScrollView>
      )}

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={styles.viewer}>
          {open && <Image source={open.full} style={styles.full} resizeMode="contain" />}
          <View style={styles.viewerBar}>
            {open?.mine && open.id ? <IconButton icon="delete-outline" iconColor="#fff" onPress={() => remove(open)} accessibilityLabel={tx("Remove")} /> : <View />}
            <IconButton icon="close" iconColor="#fff" onPress={() => setOpen(null)} accessibilityLabel={tx("Close")} />
          </View>
          {open?.waiting && <Text style={styles.viewerNote}>⏳ {open.caption ? tx(open.caption) : tx("Waiting for network to upload")}</Text>}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 96, height: 96, borderRadius: 12 },
  badge: { position: "absolute", top: 4, right: 4, borderRadius: 10, minWidth: 20, height: 20, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  viewer: { flex: 1, backgroundColor: "rgba(0,0,0,0.94)", justifyContent: "center" },
  full: { width: "100%", height: "80%" },
  viewerBar: { position: "absolute", top: 36, left: 8, right: 8, flexDirection: "row", justifyContent: "space-between" },
  viewerNote: { color: "#fff", textAlign: "center", marginTop: 12 },
});
