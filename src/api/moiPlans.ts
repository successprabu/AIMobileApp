import { call } from "./mahal";

/**
 * DigiMoi plans in the app (API: MoiPlus/Plans, MoiPlus/PassOrder, Payment/apporder, MoiPlus/Brand).
 * The app has no payment window: an order is made here and paid on the website's pay page in the phone's browser.
 */

export type PlanFunction = {
  id: number;
  functionName: string;
  functionDate: string;
  passUntil?: string | null;
  passActive: boolean;
  trial: boolean;
  passEnds: string;
};
export type MoiPlanInfo = {
  tier: "Free" | "Standard" | "Premium" | "Unlimited";
  active: boolean;
  premium: boolean;
  plan: string;
  endDate?: string | null;
  daysLeft: number;
  receipts: number;
  receiptLimit?: number | null;
  canAddReceipts: boolean;
  reason?: string | null;
  owner: boolean;
  functions: PlanFunction[];
  prices: { pass: number; standardYearly: number; premiumYearly: number; standardMonthly?: number };
  passDays: number;
  /** When DigiMoi access ends (trial, 97-day pass or plan), whether it has, and the renew-by date customers are told. */
  accessEnd?: string | null;
  locked?: boolean;
  keepDataUntil?: string | null;
  /** Last day of a pass bought now (97 days from registration); false once that has passed. */
  passEnds?: string;
  passAvailable?: boolean;
  passHelpers: number;
  standardHelpers: number;
  aiPagesPerYear: number;
};
export type Brand = { name: string; phone?: string | null; line?: string | null };

export const getMoiPlans = () => call<MoiPlanInfo>("get", "MoiPlus/Plans");

/** Makes the pass order (the terms must be accepted) and returns the pay link to open in the browser. */
export const passOrder = (functionId: number) =>
  call<{ orderId: string; payUrl: string }>("post", "MoiPlus/PassOrder", { functionId, acceptTerms: true });

export type PlanStatus = { plan: string; paid: boolean; accessEnd?: string | null; locked?: boolean; keepDataUntil?: string | null; passAvailableUntil?: string | null };
/** DigiMoi plan status of the signed-in user (null data for other products). */
export const getPlanStatus = () => call<PlanStatus | null>("get", "Plan/Status");

/** Standard or Premium, yearly: returns the pay link to open in the browser. */
export const planOrder = (plan: "standard" | "premium") =>
  call<{ orderId: string; payUrl: string }>("post", "Payment/apporder", { plan, billingCycle: "yearly" });

/** Any plan in the server's price list (e.g. construction-yearly): returns the pay link to open in the browser. */
export const appOrder = (plan: string, billingCycle: "monthly" | "yearly") =>
  call<{ orderId: string; payUrl: string }>("post", "Payment/apporder", { plan, billingCycle });

/** Turns on AutoPay for a plan: returns the pay page link to open in the browser. */
export const autoPayStart = (plan: string, billingCycle: "monthly" | "yearly") =>
  call<{ subscriptionId: string; payUrl: string }>("post", "AutoPay/AppStart", { plan, billingCycle });

export type AutoPayRow = { plan: string; billingCycle: string; amount: number; status: string; currentEnd?: string | null };
/** AutoPay of one product for the signed-in owner (null when none). */
export const myAutoPay = (product: "moitech" | "mahal" | "construction") =>
  call<{ autoPay: AutoPayRow | null }>("get", `AutoPay/Mine?product=${product}`);
export const stopAutoPay = (product: "moitech" | "mahal" | "construction") =>
  call<{ status: string }>("post", `AutoPay/Cancel?product=${product}`);
export const autoPayIsOn = (a?: AutoPayRow | null) => !!a && ["authenticated", "active", "pending"].includes(a.status);

export type MahalPlan = {
  plan: string; cycle: string; paid: boolean; endDate: string; daysLeft: number; ended: boolean; trialDays: number;
  monthly: number; yearly: number; yearlySaving: number; autoPay: boolean; isOwner: boolean;
};
export const getMahalPlan = () => call<MahalPlan>("get", "MahalBooking/Plan");

export type Invoice = { orderId: string; number: string; date: string; item: string; amount: number; url: string };
/** The signed-in owner's paid plans and passes with invoice links (one product). */
export const myInvoices = (product: "moitech" | "mahal" | "construction") => call<Invoice[]>("get", `Payment/myinvoices?product=${product}`);

export const getBrand = () => call<{ premium: boolean; canEdit: boolean; saved: Brand | null; brand: Brand | null }>("get", "MoiPlus/Brand");
export const saveBrand = (b: Brand) => call<Brand | null>("post", "MoiPlus/Brand", b);

let brandCache: Brand | null | undefined;
/** The Premium print line (cached for the session), or null. */
export async function printBrand(): Promise<Brand | null> {
  if (brandCache !== undefined) return brandCache;
  const r = await getBrand();
  brandCache = r.ok ? r.data?.brand ?? null : null;
  return brandCache;
}
export const forgetPrintBrand = () => {
  brandCache = undefined;
};
export const brandLine = (b?: Brand | null) => (b?.name ? [b.name, b.phone, b.line].filter(Boolean).join(" · ") : "");
