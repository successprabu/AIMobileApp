import { Linking } from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { fmtRange, type Booking, type Mahal, type PaymentLine } from "../api/mahal";
import type { Invoice, Reminder } from "../api/mahalOps";
import { formatInr } from "./formatCurrency";

/**
 * WhatsApp messages a hall sends its customers (reminders, thank-you, Moitech offer, invoice), in English and Tamil,
 * and the invoice PDF. Same text as the website (Account_UI src/components/mahal/hallMessages.js).
 */

export const waDigits = (phone?: string | null) => {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

/** Opens WhatsApp with the message ready (app if installed, else wa.me). Resolves false if nothing could open. */
export async function openWhatsApp(phone: string, text: string): Promise<boolean> {
  const msg = encodeURIComponent(text);
  const app = `whatsapp://send?phone=${waDigits(phone)}&text=${msg}`;
  try {
    await Linking.openURL((await Linking.canOpenURL(app)) ? app : `https://wa.me/${waDigits(phone)}?text=${msg}`);
    return true;
  } catch {
    return false;
  }
}

export const MOITECH_LINK = "https://mysuccess.azurewebsites.net/purchase";
const STATUS_LINK = "https://mysuccess.azurewebsites.net/mahals/status";
const REVIEW_LINK = "https://mysuccess.azurewebsites.net/mahals/review";

type MsgData = Partial<Reminder> & { customerName: string; mahalName?: string; fromDate: string; toDate?: string };
type Kind = "balance" | "tomorrow" | "thanks" | "moitech";

const TEXT: Record<"en" | "ta", Record<Kind, (r: MsgData) => string> & { invoice: (inv: Invoice) => string }> = {
  en: {
    balance: (r) => `Hello ${r.customerName}, a reminder from ${r.mahalName}: your ${r.eventType || 'event'} is on ${fmtRange(r.fromDate, r.toDate)}. Balance due: ${formatInr(r.balance)}. Please pay before the event. Ref ${r.bookingRef || ''}. Pay or check: ${STATUS_LINK}?ref=${r.bookingRef || ''}`,
    tomorrow: (r) => `Hello ${r.customerName}, your ${r.eventType || 'event'} at ${r.mahalName} is tomorrow (${fmtRange(r.fromDate, r.toDate)}). We are ready for you. For anything, call ${r.hallPhone || 'the hall'}.`,
    thanks: (r) => `Thank you ${r.customerName} for celebrating at ${r.mahalName}! We hope everything went well. Please rate us here: ${REVIEW_LINK}?ref=${r.bookingRef || ''} and remember us for your next function.`,
    moitech: (r) => `Hello ${r.customerName}, congratulations on your ${r.eventType || 'function'} at ${r.mahalName}! Record every moi gift on your phone with DigiMoi, free for 7 days. Helpers can write from their own phones and you get totals the same evening: ${MOITECH_LINK}`,
    invoice: (inv) => `Hello ${inv.booking.customerName}, invoice ${inv.invoiceNumber} from ${inv.hall.mahalName} for ${fmtRange(inv.booking.fromDate, inv.booking.toDate)}. Total ${formatInr(inv.amounts.total)}, paid ${formatInr(inv.amounts.paid)}, balance ${formatInr(inv.amounts.balance)}. Thank you!`,
  },
  ta: {
    balance: (r) => `வணக்கம் ${r.customerName}, ${r.mahalName} நினைவூட்டல்: உங்கள் ${r.eventType || 'நிகழ்வு'} ${fmtRange(r.fromDate, r.toDate)} அன்று. மீதித் தொகை: ${formatInr(r.balance)}. நிகழ்வுக்கு முன் செலுத்தவும். எண் ${r.bookingRef || ''}. செலுத்த / பார்க்க: ${STATUS_LINK}?ref=${r.bookingRef || ''}`,
    tomorrow: (r) => `வணக்கம் ${r.customerName}, ${r.mahalName}-இல் உங்கள் ${r.eventType || 'நிகழ்வு'} நாளை (${fmtRange(r.fromDate, r.toDate)}). நாங்கள் தயாராக உள்ளோம். ஏதேனும் தேவைக்கு ${r.hallPhone || 'மண்டபத்தை'} அழைக்கவும்.`,
    thanks: (r) => `${r.mahalName}-இல் கொண்டாடியதற்கு நன்றி ${r.customerName}! எல்லாம் சிறப்பாக நடந்திருக்கும் என நம்புகிறோம். உங்கள் மதிப்பீட்டை இங்கே தாருங்கள்: ${REVIEW_LINK}?ref=${r.bookingRef || ''} — அடுத்த விழாவுக்கும் எங்களை நினைவில் கொள்ளுங்கள்.`,
    moitech: (r) => `வணக்கம் ${r.customerName}, ${r.mahalName}-இல் உங்கள் ${r.eventType || 'விழா'}க்கு வாழ்த்துகள்! ஒவ்வொரு மொய்யையும் DigiMoi மூலம் கைபேசியில் பதிவு செய்யுங்கள் — 7 நாட்கள் இலவசம். உதவியாளர்கள் தங்கள் கைபேசியிலேயே எழுதலாம், அன்று மாலையே மொத்தம் கிடைக்கும்: ${MOITECH_LINK}`,
    invoice: (inv) => `வணக்கம் ${inv.booking.customerName}, ${inv.hall.mahalName} விலைப்பட்டியல் ${inv.invoiceNumber} — ${fmtRange(inv.booking.fromDate, inv.booking.toDate)}. மொத்தம் ${formatInr(inv.amounts.total)}, செலுத்தியது ${formatInr(inv.amounts.paid)}, மீதி ${formatInr(inv.amounts.balance)}. நன்றி!`,
  },
};


/** Message for a reminder kind; lang "ta" gives Tamil, anything else English. */
export const hallMessage = (kind: Kind, data: MsgData, lang: string) => TEXT[lang === "ta" ? "ta" : "en"][kind](data);
export const invoiceMessage = (inv: Invoice, lang: string) => TEXT[lang === "ta" ? "ta" : "en"].invoice(inv);

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "");

/** A4 invoice page (the same layout as the website's printed invoice). */
export function invoiceHtml(inv: Invoice): string {
  const h = inv.hall;
  const a = inv.amounts;
  const gst = !!h.gstEnabled && h.gstRate > 0;
  const address = [h.addressLine1, h.addressLine2, h.landmark, [h.districtName, h.stateName].filter(Boolean).join(", "), h.pincode]
    .filter(Boolean).map(esc).join(", ");
  // Package and add-on lines when the booking has them (the hall rent line is the rest of the total).
  const base: [string, number][] = inv.lines?.length ? inv.lines.map((l) => [l.label, l.amount] as [string, number]) : [["Hall rent", a.rent]];
  const unit = (c: NonNullable<Invoice["charges"]>[number]) =>
    c.meterFrom != null && c.meterTo != null
      ? ` (meter ${c.meterFrom} → ${c.meterTo} = ${c.qty} units × ${formatInr(c.rate)})`
      : c.qty && c.qty !== 1 ? ` (${c.qty} × ${formatInr(c.rate)})` : "";
  const rows: [string, number][] = [
    ...base,
    ...(a.discount > 0 ? ([["Discount", -a.discount]] as [string, number][]) : []),
    // Final bill: extra charges after the event.
    ...(inv.charges ?? []).map((c) => [`${c.name}${unit(c)}${c.note ? ` · ${c.note}` : ""}`, c.amount] as [string, number]),
  ];
  const cancelled = inv.booking.status === "Cancelled" || inv.booking.status === "Rejected";
  const refunds = inv.refunds ?? [];
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(inv.invoiceNumber)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: Inter, "Noto Sans Tamil", system-ui, sans-serif; color: #0f172a; font-size: 13px; }
  h1 { font-size: 22px; margin: 0; } .muted { color: #64748b; } .right { text-align: right; }
  .top { display: flex; justify-content: space-between; gap: 24px; border-bottom: 3px solid #7f1d1d; padding-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; } td, th { padding: 8px 6px; border-bottom: 1px solid #e2e8f0; text-align: left; }
  th { background: #f8fafc; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: #475569; }
  .total td { font-weight: 700; font-size: 15px; border-top: 2px solid #0f172a; }
  .box { display: flex; justify-content: space-between; gap: 24px; margin-top: 16px; }
  .foot { margin-top: 32px; font-size: 11px; color: #64748b; }
  .terms { margin-top: 24px; padding: 12px; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 11.5px; line-height: 1.5; }
</style></head><body>
<div class="top"><div><h1>${esc(h.mahalName)}</h1><div class="muted">${address}</div>
${h.contactNumber ? `<div>Phone: ${esc(h.contactNumber)}</div>` : ''}${gst ? `<div><b>GSTIN: ${esc(h.gstin)}</b></div>` : ''}</div>
<div class="right"><div style="font-size:18px;font-weight:700">${gst ? 'TAX INVOICE' : 'INVOICE'}</div>
<div>No. <b>${esc(inv.invoiceNumber)}</b></div><div>Date: ${day(inv.invoiceDate)}</div><div class="muted">Booking ${esc(inv.booking.bookingRef || '')}</div></div></div>
<div class="box"><div><div class="muted">Billed to</div><b>${esc(inv.booking.customerName)}</b><div>${esc(inv.booking.primary_phone)}</div>${inv.booking.email ? `<div>${esc(inv.booking.email)}</div>` : ''}</div>
<div class="right"><div class="muted">Event</div><b>${esc(inv.booking.eventType || 'Event')}</b><div>${esc(fmtRange(inv.booking.fromDate, inv.booking.toDate))}</div>${inv.booking.guestCount ? `<div>${esc(inv.booking.guestCount)} guests</div>` : ''}</div></div>
<table><tr><th>Description</th><th class="right">Amount (₹)</th></tr>
${rows.map(([t, v]: [string, number]) => `<tr><td>${esc(t)}</td><td class="right">${esc(formatInr(v))}</td></tr>`).join('')}
${gst ? `<tr><td>Taxable value (SAC 997212)</td><td class="right">${esc(formatInr(a.taxable))}</td></tr>
<tr><td>CGST @ ${h.gstRate / 2}%</td><td class="right">${esc(formatInr(a.cgst))}</td></tr>
<tr><td>SGST @ ${h.gstRate / 2}%</td><td class="right">${esc(formatInr(a.sgst))}</td></tr>` : ''}
<tr class="total"><td>Total${gst ? ' (incl. GST)' : ''}</td><td class="right">${esc(formatInr(a.total))}</td></tr></table>
<table><tr><th>Payments received</th><th>Method</th><th class="right">Amount (₹)</th></tr>
${inv.payments.length ? inv.payments.map((p) => `<tr><td>${day(p.date)}${p.receiptNo ? ` · ${esc(p.receiptNo)}` : ''}</td><td>${esc(p.payMethod || '')}${p.online ? ' (online)' : ''}</td><td class="right">${esc(formatInr(p.amount))}</td></tr>`).join('') : `<tr><td colspan="2">Paid so far</td><td class="right">${esc(formatInr(a.paid))}</td></tr>`}
${refunds.map((p) => `<tr><td>${day(p.date)} · Refund ${esc(p.receiptNo || '')}</td><td>${esc(p.payMethod || '')}</td><td class="right">− ${esc(formatInr(p.amount))}</td></tr>`).join('')}
${cancelled
    ? `<tr class="total"><td colspan="2">Booking cancelled${inv.booking.cancelReason ? ` (${esc(inv.booking.cancelReason)})` : ''}. Kept as cancellation charge</td><td class="right">${esc(formatInr(Math.max(0, a.paid - (a.refunded ?? 0))))}</td></tr>`
    : `<tr class="total"><td colspan="2">Balance due</td><td class="right">${esc(formatInr(a.balance))}</td></tr>`}</table>
${h.terms ? `<div class="terms"><b>Terms and conditions</b><div>${esc(h.terms).replace(/\n/g, '<br>')}</div>${inv.booking.termsAcceptedDt ? `<div class="muted">Accepted by the customer online on ${day(inv.booking.termsAcceptedDt)}.</div>` : ''}</div>` : ''}
<div class="foot">This is a computer-generated invoice. Made with My Success · mysuccess.azurewebsites.net</div>
</body></html>`;
}

/** Makes the invoice PDF on the phone and opens the share sheet (WhatsApp, print, save to Files…). */
export async function shareInvoicePdf(inv: Invoice): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: invoiceHtml(inv) });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: inv.invoiceNumber, UTI: "com.adobe.pdf" });
  } else {
    await Print.printAsync({ uri });
  }
}

/* ------------------------------------------------------------------ receipts (one payment or refund) */

/** WhatsApp text for one payment or refund. lang "ta" gives Tamil. Same text as the website. */
export function receiptMessage(p: PaymentLine, b: Booking, hallName: string, lang: string): string {
  const d = new Date(p.date).toLocaleDateString("en-IN");
  const by = p.payMethod ? (lang === "ta" ? ` (${p.payMethod})` : ` by ${p.payMethod}`) : "";
  if (lang === "ta") {
    return p.kind === "Refund"
      ? `வணக்கம் ${b.customerName}, ${hallName} உங்கள் முன்பதிவு ${b.bookingRef || ""}-க்கு ${formatInr(p.amount)} திருப்பி அளித்துள்ளது${by}. எண் ${p.receiptNo}, ${d}.`
      : `வணக்கம் ${b.customerName}, ${hallName}-இல் உங்கள் முன்பதிவு ${b.bookingRef || ""}-க்கு ${formatInr(p.amount)} பெறப்பட்டது${by}. ரசீது எண் ${p.receiptNo}, ${d}. நன்றி!`;
  }
  return p.kind === "Refund"
    ? `Hello ${b.customerName}, ${hallName} has refunded ${formatInr(p.amount)}${by} for booking ${b.bookingRef || ""}. Refund no. ${p.receiptNo}, ${d}.`
    : `Hello ${b.customerName}, we received ${formatInr(p.amount)}${by} for your booking ${b.bookingRef || ""} at ${hallName}. Receipt no. ${p.receiptNo}, ${d}. Thank you!`;
}

/** A5 receipt page for one payment or refund, with the hall's details and terms (same layout as the website). */
export function receiptHtml(p: PaymentLine, b: Booking, hall?: Mahal | null): string {
  const refund = p.kind === "Refund";
  const address = hall
    ? [hall.addressLine1, hall.addressLine2, hall.landmark, [hall.districtName, hall.stateName].filter(Boolean).join(", "), hall.pincode].filter(Boolean).map(esc).join(", ")
    : "";
  const paid = b.paid ?? (b.advance || 0) + (b.rcdAmount || 0);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(p.receiptNo)}</title>
<style>
  @page { size: A5; margin: 12mm; }
  body { font-family: Inter, "Noto Sans Tamil", system-ui, sans-serif; color: #0f172a; font-size: 13px; }
  h1 { font-size: 19px; margin: 0; } .muted { color: #64748b; } .right { text-align: right; }
  .top { border-bottom: 3px solid ${refund ? "#b91c1c" : "#7f1d1d"}; padding-bottom: 10px; display: flex; justify-content: space-between; gap: 16px; }
  .amount { margin: 18px 0; padding: 14px; border-radius: 10px; background: ${refund ? "#fef2f2" : "#f0fdf4"}; font-size: 22px; font-weight: 800; text-align: center; }
  table { width: 100%; border-collapse: collapse; } td { padding: 6px 4px; border-bottom: 1px solid #e2e8f0; }
  .terms { margin-top: 16px; font-size: 10.5px; color: #475569; line-height: 1.45; }
  .foot { margin-top: 20px; font-size: 10px; color: #64748b; }
</style></head><body>
<div class="top"><div><h1>${esc(hall?.mahalName || b.mahalName || "")}</h1><div class="muted">${address}</div>${hall?.contactNumber ? `<div>Phone: ${esc(hall.contactNumber)}</div>` : ""}</div>
<div class="right"><div style="font-size:16px;font-weight:700">${refund ? "REFUND RECEIPT" : "RECEIPT"}</div><div>No. <b>${esc(p.receiptNo)}</b></div><div>${day(p.date)}</div></div></div>
<div class="amount">${refund ? "Refunded" : "Received"} ${esc(formatInr(p.amount))}</div>
<table>
<tr><td class="muted">${refund ? "Paid to" : "Received from"}</td><td class="right"><b>${esc(b.customerName)}</b> · ${esc(b.primary_phone || "")}</td></tr>
<tr><td class="muted">Booking</td><td class="right">${esc(b.bookingRef || "")} · ${esc(b.eventType || "Event")} · ${esc(fmtRange(b.fromDate, b.toDate))}</td></tr>
<tr><td class="muted">Method</td><td class="right">${esc(p.payMethod || "—")}${p.online ? " (online)" : ""}</td></tr>
${p.note ? `<tr><td class="muted">Note</td><td class="right">${esc(p.note)}</td></tr>` : ""}
${refund ? "" : `<tr><td class="muted">Total paid so far</td><td class="right">${esc(formatInr(paid))}</td></tr>
<tr><td class="muted">Balance due</td><td class="right"><b>${esc(formatInr(b.balance))}</b></td></tr>`}
</table>
${hall?.terms ? `<div class="terms"><b>Terms:</b> ${esc(hall.terms).replace(/\n/g, "<br>")}</div>` : ""}
<div class="foot">Computer-generated receipt. Made with My Success · mysuccess.azurewebsites.net</div>
</body></html>`;
}

/** Makes the receipt PDF on the phone and opens the share sheet. */
export async function shareReceiptPdf(p: PaymentLine, b: Booking, hall?: Mahal | null): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: receiptHtml(p, b, hall), width: 420, height: 595 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: p.receiptNo, UTI: "com.adobe.pdf" });
  } else {
    await Print.printAsync({ uri });
  }
}
