import axios from "axios";
import { Platform } from "react-native";
import { BASE_URL } from "./endpoints";
import { call, type ApiResult } from "./mahal";
import { getStoredUserJson } from "../storage/userStorage";

/** Community feed (API: SocialController). Every call resolves to { ok, message, data } and never throws. */

export type Post = {
  id: number;
  authorId: number;
  authorName: string;
  product?: string | null;
  text?: string | null;
  likeCount: number;
  commentCount: number;
  createdDt: string;
  photoIds: number[];
  liked: boolean;
  mine: boolean;
  canDelete: boolean;
  hidden: boolean;
  reportCount: number;
};
export type Comment = { id: number; userId: number; authorName: string; text: string; createdDt: string; hidden: boolean; mine: boolean; canDelete: boolean };

const R = "Social/";

export const getFeed = (opts: { before?: number; mine?: boolean; reported?: boolean } = {}) =>
  call<{ items: Post[]; hasMore: boolean }>("get", `${R}Feed`, undefined, { before: opts.before, mine: opts.mine || undefined, reported: opts.reported || undefined, pageSize: 15 });
export const getPost = (id: number) => call<Post>("get", `${R}Post`, undefined, { id });
export const deletePost = (id: number) => call<{ id: number }>("post", `${R}Delete`, { id });
export const likePost = (postId: number, like: boolean) => call<{ postId: number; liked: boolean; likeCount: number }>("post", `${R}Like`, { postId, like });
export const getComments = (postId: number) => call<Comment[]>("get", `${R}Comments`, undefined, { postId });
export const addComment = (postId: number, text: string) => call<Comment>("post", `${R}Comment`, { postId, text });
export const deleteComment = (id: number) => call<{ id: number }>("post", `${R}DeleteComment`, { id });
export const reportPost = (postId: number, commentId?: number, reason?: string) => call<null>("post", `${R}Report`, { postId, commentId: commentId ?? null, reason: reason ?? null });
export const blockUser = (userId: number, block = true) => call<{ userId: number; blocked: boolean }>("post", `${R}Block`, { userId, block });
export const getBlocked = () => call<{ userId: number; name: string }[]>("get", `${R}Blocked`);
export const moderate = (postId: number, hide: boolean, commentId?: number) => call<null>("post", `${R}Moderate`, { postId, commentId: commentId ?? null, hide });

/** An <Image> source for a post photo (the request carries the sign-in). */
export const photoSource = (id: number, token: string | undefined, thumb = true) => ({
  uri: `${BASE_URL}${R}Photo/${id}${thumb ? "?size=thumb" : ""}`,
  headers: token ? { Authorization: `Bearer ${token}` } : undefined,
});

/** Creates a post. photos: already-shrunk local files { full, thumb }. */
export async function createPost(text: string, photos: { full: string; thumb?: string }[], onProgress?: (pct: number) => void): Promise<ApiResult<Post>> {
  const form = new FormData();
  if (text.trim()) form.append("text", text.trim());
  const part = async (uri: string, name: string) =>
    Platform.OS === "web" ? await (await fetch(uri)).blob() : ({ uri, name, type: "image/jpeg" } as unknown as Blob);
  for (let i = 0; i < photos.length; i++) {
    form.append(`file${i}`, await part(photos[i].full, `photo${i}.jpg`), `photo${i}.jpg`);
    const th = photos[i].thumb;
    if (th) form.append(`thumb${i}`, await part(th, `thumb${i}.jpg`), `thumb${i}.jpg`);
  }
  try {
    const raw = await getStoredUserJson();
    const token = raw ? (JSON.parse(raw) as { token?: string }).token : undefined;
    const res = await axios.post(`${BASE_URL}${R}Create`, form, {
      timeout: 120000,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(Platform.OS === "web" ? {} : { "Content-Type": "multipart/form-data" }) },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    });
    const json = (res.data ?? {}) as { result?: boolean; message?: string; data?: Post };
    return { ok: json.result !== false, message: json.message ?? "", data: json.data };
  } catch (err) {
    const e = err as { response?: { status?: number; data?: { message?: string } } };
    return { ok: false, status: e.response?.status, message: e.response?.data?.message ?? (e.response ? "The post could not be saved." : "Could not reach the server.") };
  }
}

/** "5 min", "3 h", "2 d", or the date. The API stores UTC without a zone marker. */
export function ago(v: string): string {
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}Z`);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins} min`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h`;
  const days = Math.round(h / 24);
  return days < 7 ? `${days} d` : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
