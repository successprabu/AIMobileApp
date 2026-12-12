import { brandLine, printBrand, type Brand } from "../api/moiPlans";
/**
 * Moi receipt slips for small thermal printers (58 mm or 80 mm roll), same layout as the website.
 * The slip is made as a PDF of the roll width and sent to Android's print window, so Tamil prints
 * correctly: choose a Bluetooth receipt printer through its print service (RawBT, or the printer
 * maker's app) once, and Android remembers it.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Print from "expo-print";

export type SlipSettings = { auto: boolean; width: 58 | 80 };
export type SlipEntry = {
  id?: number;
  clientRef?: string;
  initial?: string;
  name?: string;
  villageName?: string;
  oldAmount?: number | string;
  newAmount?: number | string;
  amount?: number | string;
  payMode?: string;
  createdDt?: string;
};
export type SlipFunction = { functionName?: string; funPersionNames?: string; functionDate?: string; mahalName?: string } | null | undefined;
export type SlipLabels = Partial<Record<"title" | "old" | "new" | "total" | "paid" | "cash" | "online" | "thanks", string>>;

const KEY = "digimoi-slip";
export const DEFAULT_SLIP: SlipSettings = { auto: false, width: 58 };

export async function readSlipSettings(): Promise<SlipSettings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return { ...DEFAULT_SLIP, ...(raw ? (JSON.parse(raw) as Partial<SlipSettings>) : {}) };
  } catch {
    return { ...DEFAULT_SLIP };
  }
}

export async function saveSlipSettings(s: SlipSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const money = (n: unknown) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const when = (d?: string) => {
  const x = d ? new Date(d) : new Date();
  return (isNaN(x.getTime()) ? new Date() : x).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** brand: the Premium print line, shown at the foot instead of MySuccess. */
export function slipHtml(entry: SlipEntry, fn: SlipFunction, width: 58 | 80 = 58, labels: SlipLabels = {}, brand?: Brand | null): string {
  const L = { title: "Moi receipt", old: "Old", new: "New", total: "Total", paid: "Paid by", cash: "Cash", online: "Online", thanks: "Thank you for your blessings", ...labels };
  const mm = width === 80 ? 80 : 58;
  const no = entry.id ? `#${entry.id}` : entry.clientRef ? `#${String(entry.clientRef).slice(-6).toUpperCase()}` : "";
  const fullName = [entry.initial, entry.name].filter(Boolean).join(". ");
  const fnDate = fn?.functionDate ? new Date(fn.functionDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "";
  const row = (k: string, v: string) => `<tr><td>${esc(k)}</td><td class="r">${esc(v)}</td></tr>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=${mm}mm">
<style>
@page { size: ${mm}mm auto; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { width: ${mm}mm; padding: 3mm ${mm === 80 ? 4 : 2.5}mm 6mm; font-family: 'Noto Sans Tamil', sans-serif; font-size: ${mm === 80 ? 13 : 11.5}px; color: #000; line-height: 1.35; }
.c { text-align: center; } .fn { font-weight: 800; font-size: 1.2em; } .muted { font-size: 0.9em; }
hr { border: 0; border-top: 1px dashed #000; margin: 2mm 0; }
table { width: 100%; border-collapse: collapse; } td { padding: 0.4mm 0; vertical-align: top; }
.r { text-align: right; } .b { font-weight: 800; }
.total td { font-size: 1.35em; font-weight: 800; padding-top: 1mm; }
.name { font-size: 1.15em; font-weight: 800; word-break: break-word; }
</style></head><body>
${fn?.functionName ? `<div class="c fn">${esc(fn.functionName)}</div>` : ""}
${fn?.funPersionNames ? `<div class="c">${esc(fn.funPersionNames)}</div>` : ""}
${fnDate || fn?.mahalName ? `<div class="c muted">${esc([fnDate, fn?.mahalName].filter(Boolean).join(" · "))}</div>` : ""}
<hr>
<table><tr><td class="b">${esc(L.title)}</td><td class="r">${esc(no)}</td></tr></table>
<div class="muted">${esc(when(entry.createdDt))}</div>
<hr>
<div class="name">${esc(fullName)}</div>
${entry.villageName ? `<div>${esc(entry.villageName)}</div>` : ""}
<hr>
<table>
${Number(entry.oldAmount) ? row(L.old, money(entry.oldAmount)) : ""}
${Number(entry.newAmount) ? row(L.new, money(entry.newAmount)) : ""}
<tr class="total"><td>${esc(L.total)}</td><td class="r">${esc(money(entry.amount))}</td></tr>
${row(L.paid, entry.payMode === "Online" ? L.online : L.cash)}
</table>
<hr>
<div class="c b">🙏 ${esc(L.thanks)}</div>
<div class="c muted" style="margin-top:2mm">${brand?.name ? esc(brandLine(brand)) : "DigiMoi · mysuccessai.in"}</div>
</body></html>`;
}

/** Roll length for this slip in mm (a little generous: the printer stops at the end of the text). */
function slipLengthMm(entry: SlipEntry, fn: SlipFunction, width: 58 | 80): number {
  const line = width === 80 ? 6 : 5.4;
  const charsPerLine = width === 80 ? 34 : 24;
  let lines = 10;
  if (fn?.functionName) lines += Math.ceil(fn.functionName.length / charsPerLine);
  if (fn?.funPersionNames) lines += Math.ceil(fn.funPersionNames.length / charsPerLine);
  if (fn?.functionDate || fn?.mahalName) lines += 1;
  lines += Math.ceil(([entry.initial, entry.name].filter(Boolean).join(". ").length || 1) / charsPerLine);
  if (entry.villageName) lines += 1;
  if (Number(entry.oldAmount)) lines += 1;
  if (Number(entry.newAmount)) lines += 1;
  return Math.round(lines * line + 22);
}

const MM_TO_PT = 72 / 25.4;

/** Opens the print window with the slip. Returns an error message, or null. */
export async function printSlip(entry: SlipEntry, fn: SlipFunction, settings: SlipSettings, labels?: SlipLabels): Promise<string | null> {
  try {
    const brand = await printBrand().catch(() => null);
    const html = slipHtml(entry, fn, settings.width, labels, brand);
    const { uri } = await Print.printToFileAsync({
      html,
      width: Math.round(settings.width * MM_TO_PT),
      height: Math.round(slipLengthMm(entry, fn, settings.width) * MM_TO_PT),
      margins: { left: 0, right: 0, top: 0, bottom: 0 },
    });
    await Print.printAsync({ uri });
    return null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Closing the print window without printing is not an error.
    if (/cancel/i.test(msg)) return null;
    return msg || "Could not print";
  }
}
