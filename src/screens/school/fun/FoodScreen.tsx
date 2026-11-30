import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, IconButton, Switch, Text, TextInput } from "react-native-paper";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { schoolError } from "../../../api/school";
import { funPhoto, parentFood, saveFood, saveTemplate, staffFood, uploadFunPhoto, type FoodChart, type FoodItem, type FoodPick, type PosterTemplate } from "../../../api/schoolFun";
import { useSchoolAuth } from "../../../context/SchoolAuthContext";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Notice, PillButton } from "../../../components/ui/AuthUi";
import Sheet from "../../../components/ui/Sheet";
import { Chips, SCHOOL_GREEN, shiftDay, todayIso, ui } from "../schoolUi";
import { todayName } from "../life/lifeUi";
import { DAY_COLORS, DAY_FULL, FoodPic, FoodPoster, sharePoster, themeOf, useCatalog } from "./Poster";
import { TemplateRow, ThemeRow } from "./Pickers";

const DAYS = Object.keys(DAY_FULL);
type Meal = "snacks" | "lunch";
/** Days the menu should cover: the weekdays between From and To, else Mon–Fri (plus Sat when it has food). */
export function expectedDays(food: FoodChart): string[] {
  if (food.from && food.to && food.to >= food.from) {
    const out = new Set<string>();
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let d = new Date(`${food.from}T00:00:00Z`), n = 0; d <= new Date(`${food.to}T00:00:00Z`) && n < 14; d.setUTCDate(d.getUTCDate() + 1), n++) {
      const k = names[d.getUTCDay()];
      if (k !== "Sun") out.add(k);
    }
    return DAYS.filter((d) => out.has(d));
  }
  return DAYS.filter((d) => d !== "Sat" || (food.snacks.Sat?.length ?? 0) + (food.lunch.Sat?.length ?? 0) > 0);
}
/** "No snack for Tuesday", "No lunch for Wednesday" … */
export function missingFood(food: FoodChart): string[] {
  const out: string[] = [];
  for (const d of expectedDays(food)) {
    if (!food.snacks[d]?.length) out.push(`No snack for ${DAY_FULL[d]}`);
    if (!food.lunch[d]?.length) out.push(`No lunch for ${DAY_FULL[d]}`);
  }
  return out;
}
const ask = (title: string, msg: string, ok: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(title, msg, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: ok, onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );

const EMPTY: FoodChart = { title: "Healthy Food Menu", from: "", to: "", lunch: {}, snacks: {}, theme: "food", footer: "Eat Healthy • Stay Happy • Stay Active!", note: "", updatedAt: "" };

/** Photos used in the chart, downloaded once. */
function usePhotos(sid: string, food: FoodChart | null) {
  const { school } = useSchoolAuth();
  const [photos, setPhotos] = useState<Record<string, string | null>>({});
  const ids = useMemo(() => (food ? [...new Set([...Object.values(food.snacks), ...Object.values(food.lunch)].flat().map((x) => x.photo).filter(Boolean))] : []), [food]);
  useEffect(() => {
    if (!school || !sid) return;
    for (const id of ids) if (photos[id] === undefined) void funPhoto(sid, id, school.token).then((u) => setPhotos((m) => ({ ...m, [id]: u })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(","), sid, school]);
  return { photos, setPhotos };
}

/** Weekly snacks + lunch menu. Parents: the poster. Staff (settings / circulars): edit it. */
export default function FoodScreen() {
  const { school } = useSchoolAuth();
  return school?.user.role === "parent" ? <ParentFoodView /> : <StaffFoodView />;
}

function ParentFoodView() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const cat = useCatalog();
  const [items, setItems] = useState<{ schoolId: string; schoolName: string; food: FoodChart }[] | null>(null);
  useEffect(() => {
    void parentFood().then(setItems).catch(() => setItems([]));
  }, []);
  const first = items?.[0];
  const { photos } = usePhotos(first?.schoolId ?? "", first?.food ?? null);
  if (!items) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap}>
      {items.map((x) => (
        <View key={x.schoolId} style={{ marginBottom: 14 }}>
          <FoodPoster food={x.food} theme={themeOf(cat, x.food.theme)} school={x.schoolName} photos={photos} highlight={todayName()} />
          <PillButton label="Share menu" icon="share-variant" variant="soft" color={SCHOOL_GREEN} onPress={() => void sharePoster({ kind: "food", theme: themeOf(cat, x.food.theme), school: x.schoolName, food: x.food, photos }).catch(() => undefined)} style={{ marginTop: 10 }} />
        </View>
      ))}
      {!items.length ? <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 30 }}>🍎 The school has not added the food menu yet.</Text> : null}
    </ScrollView>
  );
}

function StaffFoodView() {
  const { school } = useSchoolAuth();
  const sid = school?.user.schoolId ?? "";
  const canEdit = school?.user.role === "superadmin" || !!school?.permissions.some((p) => p === "settings.manage" || p === "circulars");
  const { theme } = useAppTheme();
  const c = theme.colors;
  const cat = useCatalog();
  const [food, setFood] = useState<FoodChart | null>(null);
  const [schoolName, setSchoolName] = useState("");
  const [day, setDay] = useState(todayName() === "Sun" ? "Mon" : todayName());
  const [adding, setAdding] = useState<Meal | null>(null);
  const [custom, setCustom] = useState({ name: "", emoji: "🍽️" });
  const [dirty, setDirty] = useState(false);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"Edit" | "Poster">("Poster");
  const [tplV, setTplV] = useState(0);
  const [note, setNote] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const { photos, setPhotos } = usePhotos(sid, food);

  useEffect(() => {
    void staffFood(sid)
      .then((r) => {
        setFood({ ...EMPTY, ...r.food });
        setSchoolName(r.schoolName);
        if (canEdit && !Object.values(r.food.snacks ?? {}).flat().length && !Object.values(r.food.lunch ?? {}).flat().length) setView("Edit");
      })
      .catch((e) => setNote({ kind: "error", text: schoolError(e, "Could not load the food menu.") }));
  }, [sid, canEdit]);

  if (!food) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        {note ? <Notice kind={note.kind} text={note.text} /> : <ActivityIndicator color={SCHOOL_GREEN} />}
      </View>
    );
  }
  const set = (patch: Partial<FoodChart>) => {
    setFood({ ...food, ...patch });
    setDirty(true);
  };
  const setDayItems = (meal: Meal, d: string, items: FoodItem[]) => set({ [meal]: { ...food[meal], [d]: items } } as Partial<FoodChart>);
  const add = (meal: Meal, item: FoodItem) => setDayItems(meal, day, [...(food[meal][day] ?? []), item].slice(0, 6));
  /** Warns when this food is already on this day (snack or lunch); resolves true to go ahead. */
  const okToAdd = async (meal: Meal, name: string) => {
    const key = name.trim().toLowerCase();
    const where = (["snacks", "lunch"] as Meal[]).find((m) => (food[m][day] ?? []).some((x) => x.name.trim().toLowerCase() === key));
    if ((food[meal][day]?.length ?? 0) >= 6) {
      Alert.alert("Too many items", `You can add up to 6 items for ${meal === "lunch" ? "lunch" : "snack"} on ${DAY_FULL[day]}.`);
      return false;
    }
    if (!where) return true;
    return ask("Already selected", `You already selected “${name.trim()}” for ${DAY_FULL[day]}${where !== meal ? ` (${where === "lunch" ? "lunch" : "snack"})` : ""}. Do you want to add it again?`, "Add again");
  };
  const addChecked = async (meal: Meal, item: FoodItem) => {
    if (!(await okToAdd(meal, item.name))) return false;
    add(meal, item);
    return true;
  };
  const applyTemplate = (t: PosterTemplate) => {
    const meal: Meal = t.kind === "lunch" ? "lunch" : "snacks";
    if (t.week) set({ [meal]: t.week, theme: t.theme || food.theme } as Partial<FoodChart>);
    setNote({ kind: "success", text: `Filled ${meal === "lunch" ? "lunch" : "snacks"} from "${t.name}". Change any day below.` });
  };
  const thisWeek = () => {
    const t = todayIso();
    const dow = new Date(`${t}T00:00:00`).getDay();
    const mon = shiftDay(t, dow === 0 ? 1 : 1 - dow);
    set({ from: mon, to: shiftDay(mon, 4) });
  };
  const pickPhoto = async () => {
    if (!adding || !(await okToAdd(adding, custom.name.trim() || "Food"))) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted || !adding) return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (r.canceled || !r.assets[0]) return;
    setBusy(true);
    try {
      const small = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 400 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      const fileId = await uploadFunPhoto(sid, `data:image/jpeg;base64,${small.base64}`);
      setPhotos((m) => ({ ...m, [fileId]: small.uri }));
      add(adding, { name: custom.name.trim() || "Food", emoji: custom.emoji || "🍽️", tint: "#f1f5f9", photo: fileId });
      setCustom({ name: "", emoji: "🍽️" });
      setAdding(null);
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not add the photo.") });
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    const missing = missingFood(food);
    if (missing.length) {
      const list = missing.length > 8 ? `${missing.slice(0, 8).join("\n")}\n…and ${missing.length - 8} more` : missing.join("\n");
      const go = await ask("Some days are empty", `${list}\n\nSave anyway?`, "Save anyway");
      if (!go) {
        const first = expectedDays(food).find((d) => !food.snacks[d]?.length || !food.lunch[d]?.length);
        if (first) setDay(first);
        return;
      }
    }
    setBusy(true);
    try {
      setFood(await saveFood(sid, food, notify));
      setDirty(false);
      setView("Poster");
      setNote({ kind: "success", text: notify ? "🍎 Saved. Parents got a notification." : "🍎 Saved." });
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not save.") });
    } finally {
      setBusy(false);
    }
  };
  const saveWeekAsTemplate = async (meal: Meal) => {
    try {
      await saveTemplate(sid, { kind: meal, name: `${food.title || "Menu"} (${meal})`.slice(0, 60), theme: food.theme, week: food[meal] });
      setTplV((v) => v + 1);
      setNote({ kind: "success", text: "⭐ Saved as a school template." });
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not save the template.") });
    }
  };

  const catalogFor = (meal: Meal): FoodPick[] => (cat?.foods ?? []).filter((f) => f.kind === "both" || (meal === "lunch" ? f.kind === "lunch" : f.kind === "snack"));
  const mealBlock = (meal: Meal, label: string) => (
    <View style={[styles.meal, { borderColor: c.border, backgroundColor: c.surface }]}>
      <Text style={{ color: c.text, fontWeight: "800" }}>{label}</Text>
      <View style={styles.items}>
        {(food[meal][day] ?? []).map((x, i) => (
          <View key={i} style={styles.item}>
            <FoodPic item={x} photo={x.photo ? photos[x.photo] : null} size={52} />
            <Text style={{ color: c.text, fontSize: 12, textAlign: "center" }} numberOfLines={2}>{x.name}</Text>
            <Pressable onPress={() => setDayItems(meal, day, (food[meal][day] ?? []).filter((_, j) => j !== i))} hitSlop={8} style={styles.x}>
              <Text style={{ color: "#fff", fontSize: 11, fontWeight: "900" }}>✕</Text>
            </Pressable>
          </View>
        ))}
        <Pressable onPress={() => setAdding(meal)} style={[styles.item, styles.add, { borderColor: SCHOOL_GREEN }]}>
          <Text style={{ fontSize: 26, color: SCHOOL_GREEN }}>＋</Text>
          <Text style={{ color: SCHOOL_GREEN, fontSize: 12, fontWeight: "700" }}>Add</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap} keyboardShouldPersistTaps="handled">
      {note ? <Notice kind={note.kind} text={note.text} /> : null}
      {canEdit ? <Chips<"Edit" | "Poster"> items={["Poster", "Edit"]} value={view} onChange={setView} label={(v) => (v === "Edit" ? "✏️ Edit menu" : "🖼️ Poster")} color={SCHOOL_GREEN} /> : null}
      <View style={{ height: 10 }} />
      {view === "Poster" || !canEdit ? (
        <>
          <FoodPoster food={food} theme={themeOf(cat, food.theme)} school={schoolName} photos={photos} highlight={todayName()} />
          <PillButton label="Share as poster (WhatsApp, print)" icon="share-variant" variant="soft" color={SCHOOL_GREEN} onPress={() => void sharePoster({ kind: "food", theme: themeOf(cat, food.theme), school: schoolName, food, photos }).catch(() => undefined)} style={{ marginTop: 10 }} />
        </>
      ) : (
        <>
          <Text style={[ui.label, { color: c.text, marginTop: 0 }]}>✨ Ready-made weeks</Text>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>Snacks</Text>
          <TemplateRow kind="snacks" cat={cat} onPick={applyTemplate} version={tplV} />
          <Text style={{ color: c.textMuted, fontSize: 12 }}>Lunch</Text>
          <TemplateRow kind="lunch" cat={cat} onPick={applyTemplate} version={tplV} />

          <TextInput mode="outlined" dense label="Poster title" value={food.title} onChangeText={(v) => set({ title: v })} maxLength={80} style={{ marginTop: 10 }} activeOutlineColor={SCHOOL_GREEN} />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8, alignItems: "center" }}>
            <TextInput mode="outlined" dense label="From (YYYY-MM-DD)" value={food.from} onChangeText={(v) => set({ from: v })} style={{ flex: 1 }} activeOutlineColor={SCHOOL_GREEN} />
            <TextInput mode="outlined" dense label="To" value={food.to} onChangeText={(v) => set({ to: v })} style={{ flex: 1 }} activeOutlineColor={SCHOOL_GREEN} />
          </View>
          <Text onPress={thisWeek} style={{ color: SCHOOL_GREEN, fontWeight: "700", marginTop: 6 }}>📅 Use this week (Mon–Fri)</Text>

          <Text style={[ui.label, { color: c.text }]}>Day</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {DAYS.map((d) => {
              const n = (food.snacks[d]?.length ?? 0) + (food.lunch[d]?.length ?? 0);
              return (
                <Pressable key={d} onPress={() => setDay(d)} style={[styles.dayChip, { backgroundColor: day === d ? DAY_COLORS[d] : c.surface, borderColor: DAY_COLORS[d] }]}>
                  <Text style={{ color: day === d ? "#fff" : DAY_COLORS[d], fontWeight: "800" }}>
                    {DAY_FULL[d]}
                    {n ? ` · ${n}` : ""}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {mealBlock("snacks", "🍎 Snack")}
          {mealBlock("lunch", "🍛 Lunch")}

          <Text style={[ui.label, { color: c.text }]}>🎨 Poster look</Text>
          <ThemeRow cat={cat} value={food.theme} onChange={(id) => set({ theme: id })} />
          <TextInput mode="outlined" dense label="Bottom ribbon" value={food.footer} onChangeText={(v) => set({ footer: v })} maxLength={80} style={{ marginTop: 8 }} activeOutlineColor={SCHOOL_GREEN} />
          <TextInput mode="outlined" dense label="Note for parents (optional)" value={food.note} onChangeText={(v) => set({ note: v })} maxLength={300} style={{ marginTop: 8 }} activeOutlineColor={SCHOOL_GREEN} />

          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 12 }}>
            <Text style={{ color: c.text, flex: 1 }}>Notify parents when saved</Text>
            <Switch value={notify} onValueChange={setNotify} color={SCHOOL_GREEN} />
          </View>
          <PillButton label="Save menu" icon="content-save-outline" color={SCHOOL_GREEN} onPress={() => void save()} loading={busy} disabled={busy || !dirty} style={{ marginTop: 10 }} />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <PillButton label="Snacks → template" icon="star-outline" variant="soft" color={SCHOOL_GREEN} onPress={() => void saveWeekAsTemplate("snacks")} style={{ flex: 1 }} />
            <PillButton label="Lunch → template" icon="star-outline" variant="soft" color={SCHOOL_GREEN} onPress={() => void saveWeekAsTemplate("lunch")} style={{ flex: 1 }} />
          </View>
        </>
      )}

      <Sheet visible={!!adding} title={`${adding === "lunch" ? "🍛 Lunch" : "🍎 Snack"} · ${DAY_FULL[day]}`} onClose={() => setAdding(null)}>
        {adding ? (
          <>
            <Text style={{ color: c.textMuted, fontSize: 12, marginBottom: 6 }}>Tap a food to add it</Text>
            <View style={styles.grid}>
              {catalogFor(adding).map((f) => (
                <Pressable
                  key={f.id}
                  onPress={() => {
                    const meal = adding;
                    setAdding(null);
                    void addChecked(meal, { name: f.name, emoji: f.emoji, tint: f.tint, photo: "" });
                  }}
                  style={styles.pick}
                >
                  <FoodPic item={{ name: f.name, emoji: f.emoji, tint: f.tint, photo: "" }} size={50} />
                  <Text style={{ color: c.text, fontSize: 11, textAlign: "center" }} numberOfLines={2}>{f.name}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[ui.label, { color: c.text }]}>Or type your own</Text>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <TextInput mode="outlined" dense label="Emoji" value={custom.emoji} onChangeText={(v) => setCustom({ ...custom, emoji: v })} style={{ width: 80 }} activeOutlineColor={SCHOOL_GREEN} />
              <TextInput mode="outlined" dense label="Food name" value={custom.name} onChangeText={(v) => setCustom({ ...custom, name: v })} placeholder="Vegetable Briyani, Raita with Boiled Egg" style={{ flex: 1 }} activeOutlineColor={SCHOOL_GREEN} />
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              <PillButton
                label="Add"
                icon="plus"
                color={SCHOOL_GREEN}
                disabled={custom.name.trim().length < 2}
                onPress={() => {
                  const meal = adding;
                  const item = { name: custom.name.trim(), emoji: custom.emoji || "🍽️", tint: "#fef3c7", photo: "" };
                  setAdding(null);
                  void addChecked(meal, item).then((ok) => ok && setCustom({ name: "", emoji: "🍽️" }));
                }}
                style={{ flex: 1 }}
              />
              <PillButton label="With photo" icon="image" variant="soft" color={SCHOOL_GREEN} onPress={() => void pickPhoto()} loading={busy} disabled={busy || custom.name.trim().length < 2} style={{ flex: 1 }} />
            </View>
          </>
        ) : null}
      </Sheet>
      {canEdit && view === "Edit" ? <IconButton icon="eye-outline" style={{ alignSelf: "center" }} onPress={() => setView("Poster")} accessibilityLabel="Preview poster" /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  meal: { borderWidth: 1, borderRadius: 16, padding: 12, marginTop: 10 },
  items: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 },
  item: { width: 78, alignItems: "center", gap: 4 },
  add: { borderWidth: 2, borderStyle: "dashed", borderRadius: 16, height: 78, justifyContent: "center" },
  x: { position: "absolute", top: -4, right: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: "#dc2626", alignItems: "center", justifyContent: "center" },
  dayChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pick: { width: 74, alignItems: "center", gap: 2, paddingVertical: 4 },
});
