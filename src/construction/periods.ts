import { dayKey } from "../api/construction";

export type Period = "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth";
export const PERIODS: { id: Period; label: string }[] = [
  { id: "thisWeek", label: "This week" },
  { id: "lastWeek", label: "Last week" },
  { id: "thisMonth", label: "This month" },
  { id: "lastMonth", label: "Last month" },
];

/** Monday-to-Sunday weeks and calendar months, as yyyy-mm-dd (never after today). */
export function periodRange(p: Period): { from: string; to: string } {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (p === "thisMonth") return { from: dayKey(new Date(d.getFullYear(), d.getMonth(), 1)), to: dayKey(d) };
  if (p === "lastMonth") return { from: dayKey(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: dayKey(new Date(d.getFullYear(), d.getMonth(), 0)) };
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (p === "thisWeek") return { from: dayKey(monday), to: dayKey(d) };
  const lastMon = new Date(monday);
  lastMon.setDate(monday.getDate() - 7);
  const lastSun = new Date(monday);
  lastSun.setDate(monday.getDate() - 1);
  return { from: dayKey(lastMon), to: dayKey(lastSun) };
}

/** "2 Dec" */
export const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const ENTITY: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
/** Safe text for the PDF's HTML. */
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (ch) => ENTITY[ch] ?? ch);
