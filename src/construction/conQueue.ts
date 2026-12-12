/**
 * Construction entries saved on the phone and sent with one Sync call, oldest first.
 * Every entry is queued first and the queue is sent straight away, so the order is kept
 * (a worker added offline goes before the attendance that names it).
 * No network: the entry waits and goes later (on app open, every 30 s while a site screen is open, or pull to refresh).
 * The server refuses an entry: a new entry is dropped and the message shown on the form;
 * an older one stays in the list with its message, for the user to fix or discard.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import { likelyOffline, markOffline, markOnline, syncConstruction, uploadConPhoto, type PhotoEntity } from "../api/construction";
import { getStoredUserJson } from "../storage/userStorage";

const KEY = "conOfflineQueue";
const BATCH = 100;

export type ConOp =
  | "worker" | "attendance" | "report" | "material" | "materialTxn" | "task" | "photo" | "payment"
  | "expense" | "attendanceProof" | "partyBill" | "partyPayment";

export type PendingCon = {
  id: string;
  op: ConOp;
  data: Record<string, unknown>;
  /** Shown in the "waiting to send" list, e.g. "Attendance 2 Dec · 12 workers". */
  label: string;
  projectId?: number;
  savedAt: string;
  /** Login that saved it: only that login sends it (another login on the same phone must not file it under its company). */
  by?: string;
  error?: string;
};

export type SaveOutcome = { ok: boolean; queued: boolean; message: string; data?: unknown };

type Listener = (items: PendingCon[]) => void;
const listeners = new Set<Listener>();

export async function pendingCon(): Promise<PendingCon[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PendingCon[]) : [];
  } catch {
    return [];
  }
}

async function write(list: PendingCon[]) {
  if (list.length) await AsyncStorage.setItem(KEY, JSON.stringify(list));
  else await AsyncStorage.removeItem(KEY);
  listeners.forEach((l) => l(list));
}

/** Hear about changes to the queue; returns the unsubscribe. */
export function watchConQueue(l: Listener): () => void {
  listeners.add(l);
  void pendingCon().then(l);
  return () => {
    listeners.delete(l);
  };
}

export async function discardCon(id: string) {
  const list = await pendingCon();
  const gone = list.find((p) => p.id === id);
  if (gone?.op === "photo") await dropFiles(gone.data as PhotoData);
  await write(list.filter((p) => p.id !== id));
}

/** Who is signed in (user id), to keep each login's entries apart. */
async function me(): Promise<string> {
  try {
    const raw = await getStoredUserJson();
    const u = raw ? (JSON.parse(raw) as { id?: number; primary_phone?: string }) : null;
    return u ? String(u.id ?? u.primary_phone ?? "") : "";
  } catch {
    return "";
  }
}

type Outcome = { result: boolean; message: string; data?: unknown };
let flushing: Promise<Map<string, Outcome> | null> | null = null;

/**
 * Sends what is waiting: entries in one Sync call (in batches), then photos one by one. Returns each sent entry's
 * outcome, or null when the server could not be reached (nothing was sent; everything stays on the phone).
 */
export function flushCon(): Promise<Map<string, Outcome> | null> {
  if (flushing) return flushing;
  flushing = (async () => {
    const outcomes = new Map<string, Outcome>();
    const who = await me();
    if (!who) return null;
    const mine = async () => (await pendingCon()).filter((p) => !p.by || p.by === who);

    // 1. Entries (attendance, reports, materials, tasks, workers) in one Sync call per batch.
    for (;;) {
      const list = (await mine()).filter((p) => p.op !== "photo");
      // Entries already refused are sent again only after newer ones, so they never block the rest.
      const batch = [...list.filter((p) => !p.error && !outcomes.has(p.id)), ...list.filter((p) => p.error && !outcomes.has(p.id))].slice(0, BATCH);
      if (batch.length === 0) break;
      const r = await syncConstruction(batch.map((p) => ({ op: p.op, data: p.data })));
      if (r.status === undefined) markOffline();
      else markOnline();
      if (!r.ok || !r.data) {
        if (r.status === undefined || r.status === 401) return outcomes.size ? outcomes : null;
        // The whole call was refused (e.g. not a construction login): keep everything, show the reason.
        await write((await pendingCon()).map((p) => (batch.some((b) => b.id === p.id) ? { ...p, error: r.message } : p)));
        batch.forEach((b) => outcomes.set(b.id, { result: false, message: r.message }));
        return outcomes;
      }
      r.data.results.forEach((res) => {
        const item = batch[res.index];
        if (item) outcomes.set(item.id, { result: res.result, message: res.message, data: res.data });
      });
      await settle(outcomes);
      if (batch.length < BATCH) break;
    }

    // 2. Photos, one at a time (after the entries, so a task added offline exists first).
    for (const p of (await mine()).filter((x) => x.op === "photo" && !outcomes.has(x.id))) {
      const d = p.data as PhotoData;
      const r = await uploadConPhoto(d);
      if (!r.ok && r.status === undefined) markOffline();
      if (!r.ok && (r.status === undefined || r.status === 401)) return outcomes.size ? outcomes : null;
      outcomes.set(p.id, { result: r.ok, message: r.message, data: r.data });
      if (r.ok) void dropFiles(d);
      await settle(outcomes);
    }
    return outcomes;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Removes sent entries and notes why refused ones were not accepted. */
async function settle(outcomes: Map<string, Outcome>) {
  const now = await pendingCon();
  await write(
    now
      .filter((p) => outcomes.get(p.id)?.result !== true)
      .map((p) => {
        const o = outcomes.get(p.id);
        return o && !o.result ? { ...p, error: o.message || "Not saved" } : p;
      })
  );
}

type PhotoData = { projectId: number; clientRef: string; entity: PhotoEntity; entityId?: number; date: string; caption?: string; full: string; thumb?: string };
const PHOTO_DIR = `${FileSystem.documentDirectory ?? ""}con-photos/`;

async function dropFiles(d: PhotoData) {
  for (const f of [d.full, d.thumb]) if (f?.startsWith(PHOTO_DIR)) await FileSystem.deleteAsync(f, { idempotent: true }).catch(() => undefined);
}

/**
 * Keeps a photo (already shrunk) on the phone and sends it when there is network. The files are copied out of the
 * cache folder first, so the phone cannot clear them before they are sent.
 */
export async function savePhoto(p: Omit<PhotoData, "clientRef">, label: string): Promise<SaveOutcome> {
  const clientRef = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  let full = p.full;
  let thumb = p.thumb;
  if (FileSystem.documentDirectory) {
    await FileSystem.makeDirectoryAsync(PHOTO_DIR, { intermediates: true }).catch(() => undefined);
    full = `${PHOTO_DIR}${clientRef}.jpg`;
    await FileSystem.copyAsync({ from: p.full, to: full });
    if (p.thumb) {
      thumb = `${PHOTO_DIR}${clientRef}-t.jpg`;
      await FileSystem.copyAsync({ from: p.thumb, to: thumb });
    }
  }
  return saveCon("photo", { ...p, clientRef, full, thumb }, label, p.projectId);
}

/** Photos waiting on this phone for a project (and day / task), to show next to the saved ones. */
export async function pendingPhotos(projectId: number, match?: { date?: string; entity?: PhotoEntity; entityId?: number }) {
  return (await pendingCon())
    .filter((p) => p.op === "photo" && p.projectId === projectId)
    .map((p) => ({ id: p.id, error: p.error, ...(p.data as PhotoData) }))
    .filter((p) => (!match?.date || p.date === match.date) && (!match?.entity || p.entity === match.entity) && (!match?.entityId || p.entityId === match.entityId));
}

/** Saves one entry: queued on the phone, then sent with anything older that is still waiting. */
export async function saveCon(op: ConOp, data: Record<string, unknown>, label: string, projectId?: number): Promise<SaveOutcome> {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const item: PendingCon = { id, op, data, label, projectId, savedAt: new Date().toISOString(), by: await me() };
  await write([...(await pendingCon()), item]);
  // Known to be offline: keep it on the phone straight away (it goes with the next send).
  if (likelyOffline()) return { ok: true, queued: true, message: "Saved on this phone. It will be sent when there is network." };
  if (flushing) await flushing.catch(() => null);
  // Weak signal: do not keep the person waiting; after 8 seconds it is kept on the phone and sending goes on.
  const outcomes = await Promise.race([
    flushCon().catch(() => null),
    new Promise<null>((done) => setTimeout(() => done(null), 8000)),
  ]);
  const mine = outcomes?.get(id);
  if (!mine) return { ok: true, queued: true, message: "Saved on this phone. It will be sent when there is network." };
  if (!mine.result) {
    // A new entry the server refused: take it back so the user can fix the form.
    await discardCon(id);
    return { ok: false, queued: false, message: mine.message || "Not saved" };
  }
  return { ok: true, queued: false, message: mine.message || "Saved", data: mine.data };
}

/** Attendance waiting on the phone for one project and day, merged (later saves win). */
export async function pendingAttendance(projectId: number, date: string): Promise<Record<string, { status?: string | null; otHours?: number | null }>> {
  const marks: Record<string, { status?: string | null; otHours?: number | null }> = {};
  for (const p of await pendingCon()) {
    if (p.op !== "attendance" || p.data.projectId !== projectId || p.data.workDate !== date) continue;
    for (const e of (p.data.entries as { workerId: number; workerClientRef?: string; status?: string | null; otHours?: number | null }[]) ?? [])
      marks[e.workerId > 0 ? String(e.workerId) : `ref:${e.workerClientRef}`] = { status: e.status, otHours: e.otHours };
  }
  return marks;
}

/** Workers added on this phone that the server does not have yet (so attendance can be marked for them offline). */
export async function pendingWorkers(): Promise<{ clientRef: string; name: string; trade?: string }[]> {
  return (await pendingCon())
    .filter((p) => p.op === "worker" && !(Number(p.data.id) > 0))
    .map((p) => ({ clientRef: String(p.data.clientRef), name: String(p.data.name ?? ""), trade: (p.data.trade as string) || undefined }));
}

/** Materials added on this phone that the server does not have yet. */
export async function pendingMaterials(): Promise<{ clientRef: string; name: string; unit: string }[]> {
  return (await pendingCon())
    .filter((p) => p.op === "material" && !(Number(p.data.id) > 0))
    .map((p) => ({ clientRef: String(p.data.clientRef), name: String(p.data.name ?? ""), unit: String(p.data.unit ?? "Nos") }));
}

export async function clearConQueue() {
  await write([]);
}
