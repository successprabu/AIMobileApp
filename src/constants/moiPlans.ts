/**
 * DigiMoi plans (same as the website's pricing page, src/components/billing/moiPlans.js in Account_UI). Prices are
 * only for showing; the server sets what is charged.
 */

export type MoiPlanCard = {
  id: "free" | "pass" | "standard" | "premium";
  name: string;
  price: number;
  period: string;
  description: string;
  emoji: string;
  color: string;
  features: [boolean, string][];
};

export const MOI_PLANS: MoiPlanCard[] = [
  {
    id: "free", name: "Free trial", price: 0, period: "7 days", description: "Try DigiMoi before you pay", emoji: "🎁", color: "#6366F1",
    features: [[true, "1 function, up to 300 entries"], [true, "Admin only (no helpers)"], [true, "All function-day features"], [true, "Moi to return, during the trial"], [false, "AI notebook reading and voice entry"]],
  },
  {
    id: "pass", name: "Function Pass", price: 299, period: "once, for one function", description: "For one wedding or function", emoji: "🎟️", color: "#DC2626",
    features: [[true, "Unlimited entries for that function"], [true, "Up to 5 helper users"], [true, "All function-day features"], [true, "Open until 90 days after the function"], [true, "Records and reports kept forever"], [false, "Moi to return and reminders"]],
  },
  {
    id: "standard", name: "Standard", price: 999, period: "/year", description: "For families with several functions a year", emoji: "⭐", color: "#10B981",
    features: [[true, "Unlimited functions and entries"], [true, "Up to 5 helper users"], [true, "All function-day features"], [true, "Moi to return with phone reminders"], [true, "Old notebooks typed in by hand"], [false, "AI notebook reading and voice entry"]],
  },
  {
    id: "premium", name: "Premium", price: 1999, period: "/year", description: "For organisers, printers, halls and big families", emoji: "🏆", color: "#F59E0B",
    features: [[true, "Everything in Standard"], [true, "Unlimited helper users"], [true, "AI: read old notebooks from photos (300 pages a year)"], [true, "AI: say the whole entry by voice"], [true, "Your name on slips, moi book and thank-you cards"], [true, "Moi given vs received by village and by year"], [true, "Priority WhatsApp support, also on the function day"]],
  },
];

/** Label, then Free trial, Pass, Standard, Premium. */
export const MOI_COMPARE: [string, ...(boolean | string)[]][] = [
  ["Functions", "1", "1", "Unlimited", "Unlimited"],
  ["Entries", "Up to 300", "Unlimited", "Unlimited", "Unlimited"],
  ["Helper users", "None", "Up to 5", "Up to 5", "Unlimited"],
  ["Counter mode, receipt slips, QR guest entry", true, true, true, true],
  ["WhatsApp thank-you with receipt link", true, true, true, true],
  ["Moi book with front page, summary card", true, true, true, true],
  ["Reports, PDF and Excel", true, true, true, true],
  ["Moi to return list and phone reminders", "During the trial", false, true, true],
  ["Old notebooks typed in by hand", false, false, true, true],
  ["AI: read old notebooks from photos", false, false, false, "300 pages a year"],
  ["AI: say the whole entry by voice", false, false, false, true],
  ["Your name on slips, moi book and thank-you cards", false, false, false, true],
  ["Moi given vs received by village and by year", false, false, false, true],
];

export const PASS_TERMS = [
  "The pass is for one function that you choose before paying. It cannot be moved to another function.",
  "After payment, that function takes unlimited entries straight away.",
  "Entries stay open until 90 days after the function date (or 90 days from today if the function date has passed). After that the function is closed for new entries.",
  "Your records, reports, PDF and Excel downloads and the moi book stay available forever.",
  "You can add up to 5 helper users while the pass is active.",
  "This is a one-time payment. There is no AutoPay and no renewal.",
  "Your other functions stay on the free trial limits. For more functions, choose Standard or Premium. Moi to return and AI features are not part of the pass.",
  "Refund: if the pass does not switch on after payment, we switch it on or refund you in full. A pass cannot be refunded once entries have been added under it.",
  "Help: WhatsApp +91 80503 86769, or Help & support in the app.",
];
