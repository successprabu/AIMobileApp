/**
 * Moi receipts saved on the phone while there is no network (hall basements, village halls), sent later.
 * Each entry carries a clientRef, so the server saves it only once even if it is sent again.
 * Same rules as the website (Account_UI src/components/moitech/offlineQueue.js).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AxiosError } from "axios";
import { authPost } from "../api/client";
import { PATHS } from "../api/endpoints";
import type { TransactionFormData, TransactionSaveResponse } from "../types/transaction";

const KEY = "moiOfflineQueue";

export type PendingMoi = { payload: TransactionFormData; savedAt: string; error?: string };

type Listener = (items: PendingMoi[]) => void;
const listeners = new Set<Listener>();

/** A new id for one receipt, given before the first try to send it. */
export const newClientRef = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 6)}`;

export async function pendingMoi(): Promise<PendingMoi[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PendingMoi[]) : [];
  } catch {
    return [];
  }
}

async function write(list: PendingMoi[]) {
  if (list.length) await AsyncStorage.setItem(KEY, JSON.stringify(list));
  else await AsyncStorage.removeItem(KEY);
  listeners.forEach((l) => l(list));
}

/** Call with a listener to hear about changes; returns the unsubscribe. */
export function watchMoiQueue(l: Listener): () => void {
  listeners.add(l);
  void pendingMoi().then(l);
  return () => {
    listeners.delete(l);
  };
}

/** No answer from the server at all (no network, timeout), as opposed to a refusal. */
export function isOffline(e: unknown): boolean {
  const err = e as AxiosError;
  return !!err?.isAxiosError && !err.response;
}

/** Keeps a receipt on the phone to send later. */
export async function queueMoi(payload: TransactionFormData) {
  const list = (await pendingMoi()).filter((p) => p.payload.clientRef !== payload.clientRef);
  list.push({ payload: { ...payload, checkDuplicate: false }, savedAt: new Date().toISOString() });
  await write(list);
}

export async function discardMoi(clientRef: string) {
  await write((await pendingMoi()).filter((p) => p.payload.clientRef !== clientRef));
}

let flushing: Promise<number> | null = null;

/** Sends what is waiting, oldest first. Stops at the first network failure; a refusal is kept with its message. */
export function flushMoi(): Promise<number> {
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0;
    for (const item of await pendingMoi()) {
      const ref = item.payload.clientRef;
      try {
        const res = await authPost<TransactionSaveResponse>(PATHS.SAVE_TRANSACTION, item.payload as unknown as Record<string, unknown>);
        const list = await pendingMoi();
        if (res.result) {
          await write(list.filter((p) => p.payload.clientRef !== ref));
          sent++;
        } else {
          await write(list.map((p) => (p.payload.clientRef === ref ? { ...p, error: res.message || "Not saved" } : p)));
        }
      } catch (e) {
        if (isOffline(e) || (e as AxiosError)?.response?.status === 401) break;
        const msg = (e as AxiosError<{ message?: string }>)?.response?.data?.message;
        const list = await pendingMoi();
        await write(list.map((p) => (p.payload.clientRef === ref ? { ...p, error: msg || "Not saved" } : p)));
      }
    }
    return sent;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}
