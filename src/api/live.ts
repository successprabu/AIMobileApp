/** Live videos (API: Live/*). */
import { call } from "./mahal";

export type LiveItem = {
  id: number; title: string; name: string; place?: string | null; status: "created" | "live" | "ended"; since: string;
  viewers: number; reactions: number; comments: number; reports: number; reason: string; score: number; mine: boolean;
  playbackUrl?: string | null; product: string;
};
export type LiveComment = { id: number; name: string; text: string; createdDt: string; canDelete: boolean };
export type LiveActivity = {
  id: number; title: string; name: string; place?: string | null; status: "created" | "live" | "ended"; playbackUrl?: string | null;
  since: string; viewers: number; reactions: Record<string, number>; myReaction?: string | null; comments: LiveComment[];
  reason: string; canEnd: boolean;
};
export type LiveHours = { canStream: boolean; ready: boolean; minutesLeft: number; pricePerHour: number; packs: { hours: number; amount: number }[] };
export type MyLive = { id: number; title: string; status: string; playbackUrl?: string | null; broadcastUrl?: string | null; viewers: number; minutesLeft: number; endReason?: string };

export const liveList = () => call<{ items: LiveItem[]; maxAtOnce: number; isSuper: boolean }>("get", "Live/List");
export const liveActivity = (id: number) => call<LiveActivity>("get", "Live/Activity", undefined, { id });
export const liveReact = (id: number, kind: string) => call<LiveActivity>("post", "Live/React", { id, kind });
export const liveComment = (id: number, text: string) => call<LiveActivity>("post", "Live/Comment", { id, text });
export const liveDeleteComment = (id: number) => call<LiveActivity>("post", "Live/DeleteComment", { id });
export const liveReport = (id: number) => call<null>("post", "Live/Report", { id, text: "" });
export const liveContacts = (hashes: string[]) => call<{ saved: number }>("post", "Live/Contacts", { hashes });
export const liveHours = () => call<LiveHours>("get", "Live/Hours");
export const liveBuyHours = (hours: number) => call<{ payUrl: string }>("post", "Live/BuyHours", { hours });
export const liveStart = (title: string) => call<MyLive & { code?: string }>("post", "Live/Start", { title });
export const liveMine = () => call<MyLive | null>("get", "Live/Mine");
export const liveBeat = (id: number) => call<MyLive>("post", "Live/Beat", { id });
export const liveOnAir = (id: number) => call<MyLive>("post", "Live/OnAir", { id });
export const liveEnd = (id: number) => call<{ id: number; minutesBilled: number }>("post", "Live/End", { id });
