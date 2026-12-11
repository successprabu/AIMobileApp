import { call, submitEnquiry } from "./admin";
import type { ApiResult } from "./mahal";

/**
 * Support requests (API: CustomerSupportController), same endpoints as the web Help & support page.
 * The account is taken from the sign-in token on the server, so no customer id is sent.
 */

export type SupportOption = { id: number; name: string };
export type SupportOptions = { types: SupportOption[]; statuses: SupportOption[]; canRaise: boolean; premiumOnly: boolean; reason?: string | null };
export type SupportRequest = {
  id: number;
  title: string;
  typeId: number;
  type: string;
  description?: string | null;
  contactNumber: string;
  statusId: number;
  status: string;
  reply?: string | null;
  createdBy?: string | null;
  createdDt?: string | null;
  updatedDt?: string | null;
};
export type SupportForm = { typeId: number; title: string; description: string; contactNumber: string };

/** Used until Options loads (and if it fails): same ids as the API. */
export const SUPPORT_TYPES: SupportOption[] = [
  { id: 1, name: "Problem or error" },
  { id: 2, name: "Payment or plan" },
  { id: 3, name: "Login or account" },
  { id: 4, name: "How do I…" },
  { id: 5, name: "New feature idea" },
  { id: 6, name: "Other" },
];

export const STATUS_COLOR: Record<number, string> = { 1: "#0ea5e9", 2: "#f59e0b", 3: "#10b981", 4: "#64748b" };

export const supportOptions = (): Promise<ApiResult<SupportOptions>> => call<SupportOptions>("get", "CustomerSupport/Options");
export const mySupportRequests = (): Promise<ApiResult<SupportRequest[]>> => call<SupportRequest[]>("get", "CustomerSupport/Mine");
export const createSupportRequest = (f: SupportForm): Promise<ApiResult<SupportRequest>> =>
  call<SupportRequest>("post", "CustomerSupport/Create", { typeId: f.typeId, title: f.title, description: f.description, contactNumber: f.contactNumber });
export const closeSupportRequest = (id: number): Promise<ApiResult<SupportRequest>> => call<SupportRequest>("post", "CustomerSupport/Close", { id });

/**
 * School ERP users sign in to the school server, not MySuccess, so their requests go to the
 * MySuccess Enquiries inbox (the team replies by WhatsApp or email).
 */
export const sendSchoolSupport = (f: SupportForm & { name: string; school: string }) =>
  submitEnquiry({
    name: `${f.name} (${f.school})`,
    phone: f.contactNumber,
    topic: `School ERP support: ${SUPPORT_TYPES.find((t) => t.id === f.typeId)?.name ?? "Other"}`,
    message: `${f.title}\n\n${f.description}\n\n(Sent from the School app)`,
  });

/** The API stores UTC without a zone marker. */
export function fmtWhen(v?: string | null): string {
  if (!v) return "";
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}Z`);
  return isNaN(d.getTime()) ? "" : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
