import React, { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { deleteTemplate, templates, type Catalog, type PosterTemplate, type TemplateKind } from "../../../api/schoolFun";
import { schoolError } from "../../../api/school";
import { useSchoolAuth } from "../../../context/SchoolAuthContext";
import { themeOf } from "./Poster";

/** Load the ready-made + school templates of one kind; reload after saving one. */
export function useTemplates(kind: TemplateKind) {
  const { school } = useSchoolAuth();
  const sid = school?.user.schoolId ?? "";
  const [items, setItems] = useState<PosterTemplate[]>([]);
  const load = useCallback(() => {
    if (sid && sid !== "*") void templates(sid, kind).then(setItems).catch(() => undefined);
  }, [sid, kind]);
  useEffect(load, [load]);
  return { items, reload: load, sid, me: school?.user.name ?? "", admin: school?.user.role === "admin" || school?.user.role === "superadmin" };
}

/** Horizontal row of template cards (mini posters). Long-press your own to delete it. */
export function TemplateRow({ kind, cat, picked, onPick, version = 0 }: { kind: TemplateKind; cat: Catalog | null; picked?: string; onPick: (t: PosterTemplate) => void; version?: number }) {
  const { items, reload, sid, me, admin } = useTemplates(kind);
  useEffect(() => {
    if (version) reload();
  }, [version, reload]);
  if (!items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 6 }}>
      {items.map((t) => {
        const th = themeOf(cat, t.theme);
        return (
          <Pressable
            key={t.id}
            onPress={() => onPick(t)}
            onLongPress={() =>
              !t.builtin && (admin || t.createdBy === me)
                ? Alert.alert(`Delete "${t.name}"?`, undefined, [
                    { text: "Cancel", style: "cancel" },
                    { text: "Delete", style: "destructive", onPress: () => void deleteTemplate(sid, t.id).then(reload).catch((e) => Alert.alert(schoolError(e, "Could not delete."))) },
                  ])
                : undefined
            }
            style={[styles.card, { backgroundColor: th.bg[0], borderColor: picked === t.id ? "#16a34a" : th.bg[1] }, picked === t.id && { borderWidth: 3 }]}
            accessibilityLabel={`Template ${t.name}`}
          >
            <View style={[styles.cardBottom, { backgroundColor: th.bg[1] }]} />
            <Text style={{ fontSize: 30 }}>{t.sticker || th.deco || "📄"}</Text>
            <Text style={[styles.cardName, { color: th.ink }]} numberOfLines={2}>
              {t.name}
            </Text>
            {!t.builtin ? <Text style={[styles.mine, { color: th.ink }]}>★ School</Text> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function ThemeRow({ cat, value, onChange }: { cat: Catalog | null; value: string; onChange: (id: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
      {(cat?.themes ?? []).map((t) => (
        <Pressable key={t.id} onPress={() => onChange(t.id)} style={[styles.swatch, { backgroundColor: t.bg[0], borderColor: value === t.id ? "#16a34a" : t.bg[1] }, value === t.id && { borderWidth: 3 }]} accessibilityLabel={`Theme ${t.name}`}>
          <View style={[styles.swatchHalf, { backgroundColor: t.bg[1] }]} />
          <Text style={{ fontSize: 18 }}>{t.deco || "⬜"}</Text>
          <Text style={{ fontSize: 10, fontWeight: "700", color: t.ink }}>{t.name}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function StickerRow({ cat, value, onChange }: { cat: Catalog | null; value: string; onChange: (s: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, paddingVertical: 4 }}>
      {["", ...(cat?.stickers ?? [])].map((s) => (
        <Pressable key={s || "none"} onPress={() => onChange(s)} style={[styles.stk, value === s && { backgroundColor: "#dcfce7", borderColor: "#16a34a" }]}>
          <Text style={{ fontSize: s ? 24 : 12 }}>{s || "None"}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { width: 104, height: 112, borderRadius: 16, borderWidth: 2, alignItems: "center", justifyContent: "center", padding: 6, overflow: "hidden" },
  cardBottom: { position: "absolute", left: 0, right: 0, bottom: 0, height: "45%", opacity: 0.7 },
  cardName: { fontSize: 12, fontWeight: "800", textAlign: "center", marginTop: 4 },
  mine: { fontSize: 9, fontWeight: "800", marginTop: 2 },
  swatch: { width: 66, height: 60, borderRadius: 14, borderWidth: 2, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  swatchHalf: { position: "absolute", left: 0, right: 0, bottom: 0, height: "50%" },
  stk: { minWidth: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "transparent", paddingHorizontal: 6 },
});
