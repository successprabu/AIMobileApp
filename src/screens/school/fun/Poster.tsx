/**
 * Poster look for school posts (like the school's WhatsApp posters): soft gradient background,
 * floating doodles around the edge, the school name on a sign, rainbow lettering, a message board
 * and a ribbon at the bottom. Used by notices, birthday wishes, the food chart and the timetable.
 */
import React, { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, View, type DimensionValue } from "react-native";
import { Text } from "react-native-paper";
import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { catalog, type Catalog, type FoodChart, type FoodItem, type PosterTheme } from "../../../api/schoolFun";
import { Floaty } from "../schoolUi";

// ------------------------------------------------------------------ catalog
let cached: Catalog | null = null;
export function useCatalog(): Catalog | null {
  const [c, setC] = useState<Catalog | null>(cached);
  useEffect(() => {
    if (!cached) void catalog().then((x) => { cached = x; setC(x); }).catch(() => undefined);
  }, []);
  return c;
}
const PLAIN: PosterTheme = { id: "plain", name: "Plain", bg: ["#ffffff", "#f1f5f9"], ink: "#0f172a", deco: "", doodles: [] };
export const themeOf = (cat: Catalog | null, id?: string): PosterTheme => cat?.themes.find((t) => t.id === id) ?? PLAIN;
const isDark = (t: PosterTheme) => t.id === "space" || t.id === "chalk";

// ------------------------------------------------------------------ colours
const RAINBOW = ["#e11d48", "#f97316", "#eab308", "#16a34a", "#0ea5e9", "#7c3aed", "#db2777"];
export const DAY_COLORS: Record<string, string> = { Mon: "#e11d48", Tue: "#f97316", Wed: "#16a34a", Thu: "#0284c7", Fri: "#7c3aed", Sat: "#db2777" };
export const DAY_FULL: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday" };
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const x = hex(a);
  const y = hex(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
};
const shortDay = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "");

// ------------------------------------------------------------------ pieces
/** Big bubbly letters, each a different colour (spaces kept). */
export function RainbowText({ text, size, center = true }: { text: string; size: number; center?: boolean }) {
  let n = 0;
  return (
    <Text style={{ fontSize: size, lineHeight: size * 1.15, fontWeight: "900", textAlign: center ? "center" : "left" }}>
      {[...text].map((ch, i) => (
        <Text key={i} style={[styles.letter, { color: ch.trim() ? RAINBOW[n++ % RAINBOW.length] : "transparent" }]}>
          {ch}
        </Text>
      ))}
    </Text>
  );
}

const SPOTS: { top?: DimensionValue; bottom?: DimensionValue; left?: DimensionValue; right?: DimensionValue }[] = [
  { top: 6, left: 8 },
  { top: 6, right: 8 },
  { top: "34%", left: 2 },
  { top: "34%", right: 2 },
  { top: "62%", left: 4 },
  { top: "62%", right: 4 },
  { bottom: 48, left: 10 },
  { bottom: 48, right: 10 },
];

/** Background, doodles, school sign and footer ribbon around any poster content. */
export function PosterFrame({ theme, school, footer, children, still }: { theme: PosterTheme; school?: string; footer?: string; children: React.ReactNode; still?: boolean }) {
  const bands = 14;
  return (
    <View style={[styles.frame, { borderColor: theme.id === "plain" ? "#e2e8f0" : mix(theme.bg[1], "#000000", 0.08) }]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {Array.from({ length: bands }, (_, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: mix(theme.bg[0], theme.bg[1], i / (bands - 1)) }} />
        ))}
      </View>
      {theme.doodles.slice(0, SPOTS.length).map((d, i) =>
        i < 4 && !still ? (
          <Floaty key={i} emoji={d} size={24} delay={i * 350} style={SPOTS[i]} />
        ) : (
          <Text key={i} style={[styles.doodle, SPOTS[i]]} pointerEvents="none">
            {d}
          </Text>
        ),
      )}
      {school ? (
        <View style={styles.sign}>
          <Text style={styles.signText} numberOfLines={2}>
            {school}
          </Text>
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 18 }}>{children}</View>
      {footer ? (
        <View style={styles.ribbon}>
          <Text style={styles.ribbonText}>⭐ {footer} ⭐</Text>
        </View>
      ) : (
        <View style={{ height: 14 }} />
      )}
    </View>
  );
}

/** Homework, circular or exam timetable as a poster. */
export function NoticePoster({ theme, school, sticker, title, text, footer, extra }: { theme: PosterTheme; school?: string; sticker?: string; title: string; text: string; footer?: string; extra?: string }) {
  const dark = isDark(theme);
  const size = title.length <= 10 ? 40 : title.length <= 20 ? 30 : 22;
  return (
    <PosterFrame theme={theme} school={school} footer={footer}>
      {sticker ? <Text style={styles.sticker}>{sticker}</Text> : null}
      <RainbowText text={title} size={size} />
      {text ? (
        <View style={[styles.board, dark && styles.boardDark]}>
          <Text style={{ color: dark ? "#fff" : "#1f2937", fontSize: 15, lineHeight: 22, textAlign: "center" }}>{text}</Text>
        </View>
      ) : null}
      {extra ? <Text style={{ color: theme.ink, textAlign: "center", fontWeight: "700", marginTop: 8 }}>{extra}</Text> : null}
    </PosterFrame>
  );
}

/** Birthday card: rainbow "HAPPY BIRTHDAY", the child's name, photo (or a cake) and the message. */
export function WishPoster({ theme, school, title, name, photo, sticker, text, footer }: { theme: PosterTheme; school?: string; title: string; name: string; photo?: string | null; sticker?: string; text: string; footer?: string }) {
  const dark = isDark(theme);
  return (
    <PosterFrame theme={theme} school={school} footer={footer}>
      <RainbowText text={title} size={title.length > 16 ? 24 : 34} />
      <RainbowText text={name.toUpperCase()} size={26} />
      <View style={{ alignItems: "center", marginVertical: 10 }}>
        {photo ? <Image source={{ uri: photo }} style={styles.photo} /> : <Text style={{ fontSize: 96 }}>{sticker || "🎂"}</Text>}
        <Floaty emoji="🎈" size={34} delay={0} style={{ left: 6, top: 10 }} />
        <Floaty emoji="🎈" size={30} delay={500} style={{ right: 6, top: 30 }} />
        {photo ? <Floaty emoji="🎂" size={40} delay={250} style={{ right: 20, bottom: -6 }} /> : null}
      </View>
      {text ? (
        <View style={[styles.board, dark && styles.boardDark]}>
          <Text style={{ color: dark ? "#fff" : "#1f2937", fontSize: 15, lineHeight: 22, textAlign: "center" }}>{text}</Text>
        </View>
      ) : null}
    </PosterFrame>
  );
}

/** A food picture: the uploaded photo, or the emoji on a coloured plate. */
export function FoodPic({ item, photo, size = 46 }: { item: FoodItem; photo?: string | null; size?: number }) {
  if (photo) return <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: "#fff" }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: item.tint || "#f1f5f9", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" }}>
      <Text style={{ fontSize: size * 0.56 }}>{item.emoji}</Text>
    </View>
  );
}

const hasFood = (food: FoodChart, d: string) => (food.snacks[d]?.length ?? 0) + (food.lunch[d]?.length ?? 0) > 0;

/** Weekly menu poster: days × snack × lunch with food pictures. */
export function FoodPoster({ food, theme, school, photos, highlight }: { food: FoodChart; theme: PosterTheme; school?: string; photos: Record<string, string | null>; highlight?: string }) {
  const days = Object.keys(DAY_FULL).filter((d) => hasFood(food, d));
  const cell = (items: FoodItem[] | undefined) => (
    <View style={{ gap: 6 }}>
      {(items ?? []).map((x, i) => (
        <View key={i} style={{ alignItems: "center" }}>
          <FoodPic item={x} photo={x.photo ? photos[x.photo] : null} />
          <Text style={styles.foodName}>{x.name}</Text>
        </View>
      ))}
      {!items?.length ? <Text style={[styles.foodName, { color: "#94a3b8" }]}>—</Text> : null}
    </View>
  );
  return (
    <PosterFrame theme={theme} school={school} footer={food.footer}>
      <RainbowText text={food.title || "Healthy Food Menu"} size={food.title.length > 20 ? 22 : 28} />
      {food.from ? (
        <View style={styles.dates}>
          <Text style={styles.datesText}>
            {shortDay(food.from)}
            {food.to ? ` to ${shortDay(food.to)}` : ""}
          </Text>
        </View>
      ) : null}
      <View style={styles.table}>
        <View style={styles.row}>
          <Text style={[styles.th, { backgroundColor: "#f97316", width: 74 }]}>DAYS</Text>
          <Text style={[styles.th, { backgroundColor: "#16a34a", flex: 1 }]}>SNACK</Text>
          <Text style={[styles.th, { backgroundColor: "#1d4ed8", flex: 1.2 }]}>LUNCH</Text>
        </View>
        {days.map((d) => (
          <View key={d} style={[styles.row, styles.dayRow, { backgroundColor: mix(DAY_COLORS[d], "#ffffff", highlight === d ? 0.7 : 0.88) }, highlight === d && { borderColor: DAY_COLORS[d], borderWidth: 2 }]}>
            <View style={[styles.dayPill, { backgroundColor: DAY_COLORS[d] }]}>
              <Text style={styles.dayText}>{DAY_FULL[d]}</Text>
              {highlight === d ? <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>TODAY</Text> : null}
            </View>
            <View style={{ flex: 1, paddingVertical: 8 }}>{cell(food.snacks[d])}</View>
            <View style={{ flex: 1.2, paddingVertical: 8 }}>{cell(food.lunch[d])}</View>
          </View>
        ))}
        {!days.length ? <Text style={{ textAlign: "center", color: "#64748b", padding: 16 }}>No food added yet.</Text> : null}
      </View>
      {food.note ? <Text style={{ color: theme.ink, textAlign: "center", marginTop: 8 }}>{food.note}</Text> : null}
    </PosterFrame>
  );
}

/** Parents tap an emoji; staff see the counts. */
export function ReactionBar({ emojis, counts, mine, onReact }: { emojis: string[]; counts: Record<string, number>; mine?: string; onReact?: (e: string) => void }) {
  const shown = onReact ? emojis : emojis.filter((e) => counts[e]);
  if (!shown.length) return null;
  return (
    <View style={styles.reactRow}>
      {shown.map((e) => (
        <Pressable key={e} disabled={!onReact} onPress={() => onReact?.(mine === e ? "" : e)} style={[styles.react, mine === e && styles.reactMine]} accessibilityLabel={`React ${e}`}>
          <Text style={{ fontSize: 18 }}>{e}</Text>
          {counts[e] ? <Text style={{ fontSize: 12, fontWeight: "800", color: "#334155" }}>{counts[e]}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------ share as a poster file (PDF)
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
const rainbowHtml = (t: string, size: number) => {
  let n = 0;
  return `<div class="rb" style="font-size:${size}px">${[...t].map((ch) => (ch.trim() ? `<span style="color:${RAINBOW[n++ % RAINBOW.length]}">${esc(ch)}</span>` : " ")).join("")}</div>`;
};
async function dataUri(uri?: string | null) {
  if (!uri) return "";
  try {
    return `data:image/jpeg;base64,${await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 })}`;
  } catch {
    return "";
  }
}

export type SharePoster =
  | { kind: "notice"; theme: PosterTheme; school?: string; sticker?: string; title: string; text: string; footer?: string }
  | { kind: "wish"; theme: PosterTheme; school?: string; title: string; name: string; photo?: string | null; sticker?: string; text: string; footer?: string }
  | { kind: "food"; theme: PosterTheme; school?: string; food: FoodChart; photos: Record<string, string | null> };

/** Makes a one-page poster PDF (same look) and opens the share sheet — WhatsApp, print, save. */
export async function sharePoster(p: SharePoster) {
  const t = p.theme;
  const doodles = t.doodles
    .slice(0, 8)
    .map((d, i) => `<span class="dd" style="${["top:10px;left:12px", "top:10px;right:12px", "top:34%;left:6px", "top:34%;right:6px", "top:62%;left:8px", "top:62%;right:8px", "bottom:70px;left:14px", "bottom:70px;right:14px"][i]}">${d}</span>`)
    .join("");
  let body = "";
  if (p.kind === "notice") {
    body = `${p.sticker ? `<div class="st">${p.sticker}</div>` : ""}${rainbowHtml(p.title, p.title.length <= 10 ? 64 : p.title.length <= 20 ? 46 : 34)}${p.text ? `<div class="board">${esc(p.text).replace(/\n/g, "<br>")}</div>` : ""}`;
  } else if (p.kind === "wish") {
    const ph = await dataUri(p.photo);
    body = `${rainbowHtml(p.title, 54)}${rainbowHtml(p.name.toUpperCase(), 40)}<div style="text-align:center;margin:12px 0">${ph ? `<img class="ph" src="${ph}">` : `<div style="font-size:150px">${p.sticker || "🎂"}</div>`}</div><div class="board">${esc(p.text).replace(/\n/g, "<br>")}</div>`;
  } else {
    const f = p.food;
    const pics: Record<string, string> = {};
    for (const [k, v] of Object.entries(p.photos)) pics[k] = await dataUri(v);
    const cell = (l?: FoodItem[]) =>
      (l ?? []).map((x) => `<div class="fi">${x.photo && pics[x.photo] ? `<img src="${pics[x.photo]}">` : `<span class="fe" style="background:${x.tint}">${x.emoji}</span>`}<div>${esc(x.name)}</div></div>`).join("") || "—";
    const rows = Object.keys(DAY_FULL)
      .filter((d) => hasFood(f, d))
      .map((d) => `<tr style="background:${mix(DAY_COLORS[d], "#ffffff", 0.88)}"><td><span class="day" style="background:${DAY_COLORS[d]}">${DAY_FULL[d]}</span></td><td>${cell(f.snacks[d])}</td><td>${cell(f.lunch[d])}</td></tr>`)
      .join("");
    body = `${rainbowHtml(f.title || "Healthy Food Menu", 40)}${f.from ? `<div class="dates">${shortDay(f.from)}${f.to ? ` to ${shortDay(f.to)}` : ""}</div>` : ""}<table><tr><th style="background:#f97316">DAYS</th><th style="background:#16a34a">SNACK</th><th style="background:#1d4ed8">LUNCH</th></tr>${rows}</table>`;
  }
  const footer = p.kind === "food" ? p.food.footer : p.footer;
  const html = `<html><head><meta charset="utf-8"><style>
    @page{size:600px 850px;margin:0} body{margin:0;font-family:'Comic Sans MS','Baloo 2',sans-serif}
    .p{position:relative;width:600px;min-height:850px;box-sizing:border-box;padding:24px 34px 90px;background:linear-gradient(160deg,${t.bg[0]},${t.bg[1]});overflow:hidden}
    .dd{position:absolute;font-size:34px}
    .sign{margin:6px auto 14px;background:#1e3a8a;color:#fff;font-weight:900;font-size:26px;text-align:center;border-radius:18px;padding:10px 18px;width:fit-content;max-width:80%;border:3px dashed #93c5fd}
    .rb{text-align:center;font-weight:900;line-height:1.15;-webkit-text-stroke:1.5px #fff;text-shadow:0 3px 0 rgba(0,0,0,.15)}
    .st{text-align:center;font-size:80px}
    .board{margin:16px auto;background:${isDark(t) ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.88)"};color:${isDark(t) ? "#fff" : "#1f2937"};border-radius:18px;padding:16px 20px;font-size:21px;line-height:1.45;text-align:center;max-width:460px}
    .ph{width:280px;height:280px;border-radius:50%;object-fit:cover;border:8px solid #fff;box-shadow:0 6px 18px rgba(0,0,0,.2)}
    .dates{margin:8px auto 14px;background:#6d28d9;color:#fff;font-weight:800;font-size:20px;border-radius:12px;padding:6px 18px;width:fit-content}
    table{width:100%;border-collapse:separate;border-spacing:0 6px} th{color:#fff;font-size:18px;padding:8px;border-radius:10px} td{padding:8px;text-align:center;vertical-align:middle;font-size:15px;font-weight:700;color:#1e293b}
    .day{color:#fff;font-weight:900;font-size:17px;border-radius:12px;padding:8px 10px;display:inline-block}
    .fi{margin:4px 0} .fi img{width:64px;height:64px;border-radius:50%;object-fit:cover;border:3px solid #fff} .fe{display:inline-block;width:64px;height:64px;line-height:64px;border-radius:50%;font-size:36px;border:3px solid #fff}
    .rib{position:absolute;left:30px;right:30px;bottom:22px;background:#db2777;color:#fff;font-weight:900;font-size:22px;text-align:center;border-radius:14px;padding:10px;border:3px dashed #fbcfe8}
  </style></head><body><div class="p">${doodles}${p.school ? `<div class="sign">${esc(p.school)}</div>` : ""}${body}${footer ? `<div class="rib">⭐ ${esc(footer)} ⭐</div>` : ""}</div></body></html>`;
  const { uri } = await Print.printToFileAsync({ html, width: 600, height: 850 });
  await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Share poster" });
}

const styles = StyleSheet.create({
  frame: { borderRadius: 24, overflow: "hidden", borderWidth: 2, paddingTop: 14, paddingBottom: 0, minHeight: 220 },
  doodle: { position: "absolute", fontSize: 22, opacity: 0.9 },
  sign: { alignSelf: "center", backgroundColor: "#1e3a8a", borderRadius: 16, paddingHorizontal: 18, paddingVertical: 8, marginBottom: 10, maxWidth: "76%", borderWidth: 2, borderColor: "#93c5fd", borderStyle: "dashed" },
  signText: { color: "#fff", fontWeight: "900", fontSize: 17, textAlign: "center" },
  letter: { textShadowColor: "#ffffff", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  sticker: { fontSize: 56, textAlign: "center", marginBottom: 2 },
  board: { backgroundColor: "rgba(255,255,255,0.88)", borderRadius: 16, padding: 14, marginTop: 12 },
  boardDark: { backgroundColor: "rgba(255,255,255,0.12)" },
  ribbon: { margin: 14, marginTop: 16, backgroundColor: "#db2777", borderRadius: 14, paddingVertical: 9, borderWidth: 2, borderColor: "#fbcfe8", borderStyle: "dashed" },
  ribbonText: { color: "#fff", fontWeight: "900", textAlign: "center", fontSize: 15 },
  photo: { width: 190, height: 190, borderRadius: 95, borderWidth: 6, borderColor: "#fff" },
  dates: { alignSelf: "center", backgroundColor: "#6d28d9", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 5, marginTop: 6 },
  datesText: { color: "#fff", fontWeight: "800" },
  table: { marginTop: 12, gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  th: { color: "#fff", fontWeight: "900", textAlign: "center", paddingVertical: 6, borderRadius: 10, overflow: "hidden", fontSize: 13 },
  dayRow: { borderRadius: 14, paddingHorizontal: 4 },
  dayPill: { width: 70, borderRadius: 12, paddingVertical: 10, alignItems: "center" },
  dayText: { color: "#fff", fontWeight: "900", fontSize: 12 },
  foodName: { fontSize: 12, fontWeight: "700", color: "#1e293b", textAlign: "center", marginTop: 2 },
  reactRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  react: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "#f1f5f9", borderWidth: 1, borderColor: "#e2e8f0" },
  reactMine: { backgroundColor: "#dcfce7", borderColor: "#16a34a" },
});
