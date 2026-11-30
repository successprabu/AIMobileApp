/**
 * Poster templates, food chart, birthday wishes and parent reactions
 * (school server: server/school-fun.mjs). Same calls as the website.
 */
import * as FileSystem from "expo-file-system/legacy";
import { SCHOOL_SITE, schoolHttp } from "./school";

const s = (sid: string) => `/schools/${encodeURIComponent(sid)}`;

export interface PosterTheme {
  id: string;
  name: string;
  bg: [string, string];
  ink: string;
  deco: string;
  doodles: string[];
}
export interface FoodPick {
  id: string;
  name: string;
  ta: string;
  emoji: string;
  tint: string;
  kind: "lunch" | "snack" | "both";
}
export interface Catalog {
  themes: PosterTheme[];
  stickers: string[];
  foods: FoodPick[];
  reactions: string[];
}
export type TemplateKind = "homework" | "circular" | "exam" | "wish" | "timetable" | "lunch" | "snacks";
export interface FoodItem {
  name: string;
  emoji: string;
  tint: string;
  photo: string;
}
export type FoodWeek = Record<string, FoodItem[]>;
export interface PosterTemplate {
  id: string;
  kind: TemplateKind;
  name: string;
  theme: string;
  sticker: string;
  title: string;
  text: string;
  footer: string;
  builtin?: boolean;
  createdBy?: string;
  periods?: { name: string; start: string; end: string; break?: boolean }[];
  days?: string[];
  week?: FoodWeek;
}
export interface FoodChart {
  title: string;
  from: string;
  to: string;
  lunch: FoodWeek;
  snacks: FoodWeek;
  theme: string;
  footer: string;
  note: string;
  updatedAt: string;
  updatedBy?: string;
}
export interface Birthday {
  studentId: string;
  name: string;
  className: string;
  section: string;
  dob: string;
  age: number;
  inDays: number;
  wished: boolean;
}
export interface Wish {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  section: string;
  theme: string;
  sticker: string;
  title: string;
  text: string;
  footer: string;
  photo: string;
  schoolName: string;
  from: string;
  at: string;
  reactions: Record<string, number>;
  myReaction?: string;
  schoolId?: string;
}

let catalogCache: Catalog | null = null;
export async function catalog(): Promise<Catalog> {
  if (!catalogCache) catalogCache = (await schoolHttp.get<Catalog>("/school-catalog")).data;
  return catalogCache;
}

export const templates = async (sid: string, kind: TemplateKind) => (await schoolHttp.get<{ items: PosterTemplate[] }>(`${s(sid)}/templates`, { params: { kind } })).data.items;
export const saveTemplate = async (sid: string, t: Partial<PosterTemplate>) => (await schoolHttp.post<{ item: PosterTemplate }>(`${s(sid)}/templates`, t)).data.item;
export const deleteTemplate = async (sid: string, id: string) => {
  await schoolHttp.delete(`${s(sid)}/templates/${encodeURIComponent(id)}`);
};

export const staffFood = async (sid: string) => (await schoolHttp.get<{ food: FoodChart; schoolName: string }>(`${s(sid)}/food`)).data;
export const saveFood = async (sid: string, food: FoodChart, notify: boolean) => (await schoolHttp.put<{ food: FoodChart }>(`${s(sid)}/food`, { ...food, notify })).data.food;
export const parentFood = async () => (await schoolHttp.get<{ items: { schoolId: string; schoolName: string; food: FoodChart }[] }>("/parent/food")).data.items;
export const uploadFunPhoto = async (sid: string, data: string) => (await schoolHttp.post<{ fileId: string }>(`${s(sid)}/fun-photo`, { data })).data.fileId;

export const birthdays = async (sid: string) => (await schoolHttp.get<{ items: Birthday[]; today: string }>(`${s(sid)}/birthdays`)).data;
export const staffWishes = async (sid: string) => (await schoolHttp.get<{ items: Wish[] }>(`${s(sid)}/wishes`)).data.items;
export const sendWish = async (sid: string, w: { studentId: string; theme: string; sticker: string; title: string; text: string; footer: string; photo: string }) =>
  (await schoolHttp.post<{ item: Wish }>(`${s(sid)}/wishes`, w)).data.item;
export const parentWishes = async () => (await schoolHttp.get<{ items: Wish[] }>("/parent/wishes")).data.items;

export const react = async (b: { schoolId: string; kind: "circular" | "wish"; id: string; emoji: string }) =>
  (await schoolHttp.post<{ reactions: Record<string, number>; myReaction: string }>("/parent/react", b)).data;

/** A food or birthday photo, cached on the phone. */
export async function funPhoto(sid: string, fileId: string, token: string): Promise<string | null> {
  if (!fileId) return null;
  try {
    const target = `${FileSystem.cacheDirectory ?? ""}fun-${fileId}`;
    const info = await FileSystem.getInfoAsync(target);
    if (info.exists) return target;
    const r = await FileSystem.downloadAsync(`${SCHOOL_SITE}/api${s(sid)}/fun-photo/${encodeURIComponent(fileId)}`, target, { headers: { Authorization: `Bearer ${token}` } });
    return r.status === 200 ? r.uri : null;
  } catch {
    return null;
  }
}
