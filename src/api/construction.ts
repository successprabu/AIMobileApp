/**
 * Construction (SiteFlow) API: ConstructionController on the MySuccess API.
 * Reads are kept on the phone, so the last data still shows at a site with no network.
 * Saves that may happen offline go through conQueue (each carries a clientRef, so a resend never duplicates).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { Platform } from "react-native";
import { call, type ApiResult } from "./mahal";
import { BASE_URL } from "./endpoints";
import { getStoredUserJson } from "../storage/userStorage";

const R = "Construction/";
const CACHE = "con:cache:";

export type ConProject = {
  id: number;
  clientRef?: string;
  name: string;
  code?: string | null;
  clientName?: string | null;
  address?: string | null;
  city?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  budget?: number | null;
  status: "Active" | "OnHold" | "Completed";
  progressPct: number;
  isActive: boolean;
  workersToday: number;
  labourToday: number;
  openTasks: number;
  openIssues: number;
  delays: number;
  reportToday?: ReportStatus | null;
  /** Admin: spent so far (wages, materials bought, expenses, subcontractor bills) and % of the budget. */
  spent?: number | null;
  budgetPct?: number | null;
  /** Ask for a photo of the workers with attendance. */
  attendancePhoto?: boolean;
  hasSiteLocation?: boolean;
};
export type ConTotals = {
  activeProjects: number;
  workersToday: number;
  labourToday: number;
  openTasks: number;
  openIssues: number;
  delays: number;
  reportsMissing: number;
  reportsToApprove: number;
};
export type ConProjects = { projects: ConProject[]; totals: ConTotals; isAdmin: boolean };

export type StockRow = {
  materialId: number; name: string; unit: string; received: number; used: number; wasted: number; balance: number;
  /** Warn below this; low = the balance is under it. */
  minStock?: number | null; low?: boolean;
};
export type CostSplit = { labour: number; materials: number; expenses: number; subcontract: number };
export type ProjectDashboard = {
  project: Pick<ConProject, "id" | "name" | "code" | "clientName" | "address" | "city" | "startDate" | "endDate" | "budget" | "status" | "progressPct"> & {
    attendancePhoto?: boolean;
    hasSiteLocation?: boolean;
  };
  /** Admin only. */
  costs?: (CostSplit & { spent: number; budgetPct?: number | null }) | null;
  lowStock?: number;
  today: { present: number; halfDay: number; absent: number; labour: number; report?: ReportStatus | null; reportId?: number | null };
  labourWeek: number;
  labourMonth: number;
  openTasks: number;
  overdueTasks: number;
  openIssues: number;
  delays: number;
  stock: StockRow[];
  team: { id: number; name: string; role: string; phone?: string | null }[];
  isAdmin: boolean;
};

export type ConStaff = { id: number; name: string; phone: string; isActive: boolean; role: string; projectIds: number[] };
export type ConWorker = {
  id: number;
  clientRef: string;
  name: string;
  phone?: string | null;
  trade?: string | null;
  workerType: "Own" | "Subcontractor";
  subcontractor?: string | null;
  dailyWage: number;
  otRate: number;
  isActive: boolean;
};

export type AttStatus = "P" | "H" | "A";
export type AttendanceRow = {
  workerId: number;
  name: string;
  trade?: string | null;
  workerType: string;
  subcontractor?: string | null;
  dailyWage: number;
  status?: AttStatus | null;
  hours?: number | null;
  otHours?: number | null;
  wage?: number | null;
  note?: string | null;
};
/** Where the phone was when the day's attendance was saved (admin). */
export type AttendanceProof = { id: number; by: string; takenAt: string; distanceM?: number | null; accuracyM?: number | null; lat?: number | null; lng?: number | null };
export type AttendanceDay = {
  projectId: number; date: string; items: AttendanceRow[]; present: number; halfDay: number; absent: number; labour: number;
  attendancePhoto?: boolean; hasSiteLocation?: boolean; proofs?: AttendanceProof[]; attendancePhotos?: number;
};

export type ReportStatus = "Draft" | "Submitted" | "Approved";
export type DailyReport = {
  id: number;
  weather?: string | null;
  workDone?: string | null;
  plannedTomorrow?: string | null;
  delays?: string | null;
  notes?: string | null;
  progressPct?: number | null;
  status: ReportStatus;
  submittedBy?: string | null;
  submittedDt?: string | null;
  approvedBy?: string | null;
  approvedDt?: string | null;
};
export type DailyReportDay = {
  report: DailyReport | null;
  project: { id: number; name: string; progressPct: number };
  date: string;
  day: {
    present: number;
    halfDay: number;
    labour: number;
    byTrade: { trade: string; count: number }[];
    materials: { name: string; unit: string; kind: string; quantity: number }[];
    tasksDone: string[];
    issuesResolved: string[];
    issuesRaised: { title: string; causesDelay: boolean }[];
  };
  canApprove: boolean;
};
export type ReportListRow = {
  id: number;
  projectId: number;
  projectName: string;
  reportDate: string;
  status: ReportStatus;
  progressPct?: number | null;
  workDone?: string | null;
  delays?: string | null;
  submittedBy?: string | null;
  submittedDt?: string | null;
};

export type ConMaterial = { id: number; clientRef: string; name: string; unit: string; category?: string | null; minStock?: number | null };
export type TxnKind = "Received" | "Used" | "Wasted" | "Returned";
export type MaterialTxn = {
  id: number;
  clientRef: string;
  materialId: number;
  material: string;
  unit: string;
  txnDate: string;
  kind: TxnKind | "Reversal";
  quantity: number;
  rate?: number | null;
  amount?: number | null;
  supplier?: string | null;
  reference?: string | null;
  note?: string | null;
  reversesId?: number | null;
  isReversed: boolean;
  createdBy?: string | null;
};

export type TaskKind = "Task" | "Issue";
export type TaskStatus = "Open" | "InProgress" | "Done";
export type ConTask = {
  id: number;
  clientRef: string;
  kind: TaskKind;
  title: string;
  details?: string | null;
  assignedTo?: number | null;
  assignedName?: string | null;
  dueDate?: string | null;
  priority: "Low" | "Normal" | "High";
  status: TaskStatus;
  progressPct: number;
  causesDelay: boolean;
  doneDt?: string | null;
  createdBy?: string | null;
  createdDt?: string | null;
};

/** Result plus whether it came from the phone's copy because the server could not be reached. */
export type CachedResult<T> = ApiResult<T> & { fromPhone?: boolean };

/**
 * After a call finds no network, the next reads use the phone's copy at once for 30 seconds instead of each waiting
 * for its own timeout (at a site with weak signal that made every screen hang). Any call that gets through clears it.
 */
let offlineUntil = 0;
export const markOffline = () => {
  offlineUntil = Date.now() + 30000;
};
export const markOnline = () => {
  offlineUntil = 0;
};
export const likelyOffline = () => Date.now() < offlineUntil;

const READ_TIMEOUT = 10000;
const cacheKey = (path: string, params?: Record<string, unknown>) => `${CACHE}${path}?${JSON.stringify(params ?? {})}`;

async function readCache<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
const writeCache = (key: string, data: unknown) => void AsyncStorage.setItem(key, JSON.stringify(data ?? null)).catch(() => undefined);

/**
 * GET that keeps the last answer on the phone and shows it when there is no network. When this exact page was
 * never loaded (a new day at the site), `fallback` builds a usable empty page from what the phone has.
 */
async function cachedGet<T>(path: string, params?: Record<string, unknown>, fallback?: () => Promise<T | null>, checkServer = false): Promise<CachedResult<T>> {
  const key = cacheKey(path, params);
  const fromPhone = async (): Promise<CachedResult<T> | null> => {
    const copy = (await readCache<T>(key)) ?? (fallback ? await fallback() : null);
    return copy ? { ok: true, message: "Showing the last saved copy (no network).", data: copy, fromPhone: true } : null;
  };
  if (!checkServer && likelyOffline()) {
    const copy = await fromPhone();
    if (copy) return copy;
  }
  const r = await call<T>("get", `${R}${path}`, undefined, params, READ_TIMEOUT);
  if (r.ok) {
    markOnline();
    writeCache(key, r.data);
    return r;
  }
  if (r.status === undefined) {
    markOffline();
    const copy = await fromPhone();
    if (copy) return copy;
    r.message = "No network, and this page was not opened on this phone before. Open it once with network.";
  }
  if (r.status === 403) r.message = "Only construction admins and their site staff can use this. Sign out and sign in again.";
  return r;
}

/** Removes the phone's copies (on sign out). */
export async function clearConstructionCache() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CACHE));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}

/** yyyy-mm-dd of a local date (what the API takes for a day). */
export const dayKey = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A new id for an entry, made on the phone before the first send. */
export const newRef = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 6)}`;

export const getProjects = () => cachedGet<ConProjects>("Projects");
export const saveProject = (p: Record<string, unknown>) => call<{ id: number; name: string }>("post", `${R}SaveProject`, p);
export const getProjectDashboard = (projectId: number) => cachedGet<ProjectDashboard>("ProjectDashboard", { projectId });

export const listConStaff = () => call<ConStaff[]>("get", `${R}Staff`);
export const saveConStaff = (s: Record<string, unknown>) => call<{ id: number }>("post", `${R}SaveStaff`, s);

export const getWorkers = (all = false) => cachedGet<{ items: ConWorker[]; trades: string[] }>("Workers", { all });
/** Attendance for a day. Offline on a new day: the workers from the last day loaded on this phone, not marked yet. */
export const getAttendance = async (projectId: number, date: string) => {
  const last = `${CACHE}lastAttendance:${projectId}`;
  const r = await cachedGet<AttendanceDay>("Attendance", { projectId, date }, async () => {
    const prev = await readCache<AttendanceDay>(last);
    type W = Pick<AttendanceRow, "workerId" | "name" | "trade" | "workerType" | "subcontractor" | "dailyWage">;
    let workers: W[] | undefined = prev?.items;
    if (!workers) {
      const all = await readCache<{ items: ConWorker[] }>(cacheKey("Workers", { all: true }));
      workers = all?.items
        .filter((w) => w.isActive)
        .map((w) => ({ workerId: w.id, name: w.name, trade: w.trade, workerType: w.workerType, subcontractor: w.subcontractor, dailyWage: w.dailyWage }));
    }
    if (!workers) return null;
    return {
      projectId, date, present: 0, halfDay: 0, absent: 0, labour: 0,
      items: workers.map((w): AttendanceRow => ({
        workerId: w.workerId, name: w.name, trade: w.trade, workerType: w.workerType, subcontractor: w.subcontractor, dailyWage: w.dailyWage,
        status: null, hours: null, otHours: null, wage: null, note: null,
      })),
    };
  });
  if (r.ok && r.data && !r.fromPhone) writeCache(last, r.data);
  return r;
};

/** The day's report. Offline on a new day: an empty report to fill in (sent later). */
export const getDailyReport = (projectId: number, date: string) =>
  cachedGet<DailyReportDay>("DailyReport", { projectId, date }, async () => {
    const dash = await readCache<ProjectDashboard>(cacheKey("ProjectDashboard", { projectId }));
    const list = dash ? null : await readCache<ConProjects>(cacheKey("Projects"));
    const p = dash?.project ?? list?.projects.find((x) => x.id === projectId);
    if (!p) return null;
    return {
      report: null,
      project: { id: projectId, name: p.name, progressPct: p.progressPct },
      date,
      day: { present: 0, halfDay: 0, labour: 0, byTrade: [], materials: [], tasksDone: [], issuesResolved: [], issuesRaised: [] },
      canApprove: false,
    };
  });
export const listDailyReports = (params: { projectId?: number; status?: string; from?: string; to?: string }) =>
  call<ReportListRow[]>("get", `${R}DailyReports`, undefined, params);
export const approveDailyReport = (id: number, approve: boolean, comment?: string) =>
  call<{ id: number; status: ReportStatus }>("post", `${R}ApproveDailyReport`, undefined, { id, approve, comment });

export const getMaterials = () =>
  cachedGet<{ items: ConMaterial[]; units: string[] }>("Materials", undefined, async () => ({ items: [], units: ["Bag", "Kg", "Ton", "Cft", "Load", "Nos"] }));
export const getMaterialTxns = (projectId: number, materialId?: number) =>
  cachedGet<MaterialTxn[]>("MaterialTxns", { projectId, materialId }, async () => []);
export const reverseMaterialTxn = (id: number, reason: string) => call<{ id: number }>("post", `${R}ReverseMaterialTxn`, { id, reason });
export const getStock = (projectId: number, checkServer = false) =>
  cachedGet<StockRow[]>("Stock", { projectId }, async () => [], checkServer);

/** Recheck with one request during the offline cooldown before loading the rest of the Materials screen. */
export async function getMaterialsOverview(projectId: number, checkServer = false) {
  const stockCheck = checkServer && likelyOffline() ? await getStock(projectId, true) : undefined;
  return Promise.all([stockCheck ?? getStock(projectId), getMaterialTxns(projectId), getMaterials()]);
}

export const getTasks = (projectId: number, kind?: TaskKind, status?: string) =>
  cachedGet<ConTask[]>("Tasks", { projectId, kind, status }, async () => []);

export type SyncItemResult = { index: number; op: string; result: boolean; message: string; data?: unknown };
export const syncConstruction = (ops: { op: string; data: unknown }[]) =>
  call<{ results: SyncItemResult[]; saved: number; failed: number }>("post", `${R}Sync`, { ops }, undefined, 25000);

// ---------------------------------------------------------------- photos

export type PhotoEntity = "Site" | "Report" | "Task" | "Material" | "Attendance";
export type ConPhoto = {
  id: number;
  clientRef: string;
  entity: PhotoEntity;
  entityId?: number | null;
  photoDate: string;
  caption?: string | null;
  createdBy?: string | null;
  createdDt?: string | null;
};

export const getPhotos = (projectId: number, opts: { date?: string; entity?: PhotoEntity; entityId?: number } = {}) =>
  cachedGet<ConPhoto[]>("Photos", { projectId, ...opts }, async () => []);
export const deletePhoto = (id: number) => call<{ id: number }>("post", `${R}DeletePhoto`, undefined, { id });

/** An <Image> source for a saved photo (the request carries the sign-in). */
export const photoSource = (id: number, token: string | undefined, thumb = true) => ({
  uri: `${BASE_URL}${R}Photo/${id}${thumb ? "?size=thumb" : ""}`,
  headers: token ? { Authorization: `Bearer ${token}` } : undefined,
});

/** Uploads one photo already shrunk on the phone. ok=false with status undefined: no network (try later). */
export async function uploadConPhoto(p: {
  projectId: number;
  clientRef: string;
  entity: PhotoEntity;
  entityId?: number;
  date: string;
  caption?: string;
  full: string;
  thumb?: string;
}): Promise<ApiResult<{ id: number }>> {
  const form = new FormData();
  form.append("projectId", String(p.projectId));
  form.append("clientRef", p.clientRef);
  form.append("entity", p.entity);
  if (p.entityId) form.append("entityId", String(p.entityId));
  form.append("date", p.date);
  if (p.caption) form.append("caption", p.caption);
  const part = async (uri: string, name: string) =>
    Platform.OS === "web" ? await (await fetch(uri)).blob() : ({ uri, name, type: "image/jpeg" } as unknown as Blob);
  form.append("file", await part(p.full, "photo.jpg"), "photo.jpg");
  if (p.thumb) form.append("thumb", await part(p.thumb, "thumb.jpg"), "thumb.jpg");
  try {
    const raw = await getStoredUserJson();
    const token = raw ? (JSON.parse(raw) as { token?: string }).token : undefined;
    const res = await axios.post(`${BASE_URL}${R}Photos/Upload`, form, {
      timeout: 90000,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(Platform.OS === "web" ? {} : { "Content-Type": "multipart/form-data" }) },
    });
    const json = (res.data ?? {}) as { result?: boolean; message?: string; data?: { id: number } };
    return { ok: json.result !== false, message: json.message ?? "", data: json.data };
  } catch (err) {
    const e = err as { response?: { status?: number; data?: { message?: string } } };
    return {
      ok: false,
      status: e.response?.status,
      message: e.response?.data?.message ?? (e.response ? "The photo could not be saved." : "Could not reach the server."),
    };
  }
}

// ---------------------------------------------------------------- labour / wage report (admin)

export type LabourWorker = {
  workerId: number;
  name: string;
  trade?: string | null;
  workerType: string;
  subcontractor?: string | null;
  present: number;
  halfDays: number;
  absent: number;
  days: number;
  otHours: number;
  wages: number;
  sites: number;
  /** Paid in the chosen days. */
  paid: number;
  /** All time: earned minus paid and advances (negative: paid ahead). */
  balance: number;
};
export type LabourReport = {
  from: string;
  to: string;
  projectId?: number | null;
  workers: LabourWorker[];
  groups: { group: string; workers: number; days: number; wages: number }[];
  byDay: { date: string; workers: number; wages: number }[];
  totals: { workers: number; days: number; otHours: number; wages: number; paid: number; balance: number };
};
export const getLabourReport = (from: string, to: string, projectId?: number) =>
  call<LabourReport>("get", `${R}LabourReport`, undefined, { from, to, projectId });

// ---------------------------------------------------------------- payments to workers (admin)

export type ConPayment = {
  id: number;
  clientRef: string;
  workerId: number;
  worker: string;
  projectId?: number | null;
  payDate: string;
  kind: "Wage" | "Advance";
  amount: number;
  method?: string | null;
  note?: string | null;
};
export const getPayments = (params: { workerId?: number; from?: string; to?: string }) =>
  call<{ items: ConPayment[]; total: number }>("get", `${R}Payments`, undefined, params);
export const deletePayment = (id: number) => call<{ id: number }>("post", `${R}DeletePayment`, undefined, { id });

// ---------------------------------------------------------------- timeline and weekly / monthly report

export type ConEventType = "attendance" | "report" | "approved" | "delay" | "material" | "task" | "issue" | "done" | "photo" | "payment" | "expense" | "bill";
export type ConEvent = { at: string; type: ConEventType; title: string; detail?: string | null; by?: string | null };
export const getTimeline = (projectId: number, days = 14) =>
  cachedGet<{ project: { id: number; name: string }; since: string; items: ConEvent[] }>("Timeline", { projectId, days });

export type PeriodReport = {
  project: { id: number; name: string; clientName?: string | null; address?: string | null; city?: string | null; startDate?: string | null; endDate?: string | null; progressPct: number; status: string };
  from: string;
  to: string;
  progressFrom?: number | null;
  progressTo: number;
  days: { date: string; present: number; half: number; wages: number }[];
  totals: {
    workDays: number; manDays: number; labour: number; materialCost: number; expenses?: number; subcontract?: number;
    photos: number; reports: number; tasksDone: number; issuesResolved: number; openIssues: number;
  };
  expenses?: { category: string; amount: number }[];
  materials: { name: string; unit: string; received: number; used: number; wasted: number; cost: number }[];
  reports: { reportDate: string; status: ReportStatus; weather?: string | null; workDone?: string | null; delays?: string | null; progressPct?: number | null }[];
  done: { kind: TaskKind; title: string; doneDt: string }[];
  openIssues: { title: string; causesDelay: boolean; createdDt: string }[];
  isAdmin: boolean;
};
export const getPeriodReport = (projectId: number, from: string, to: string) =>
  call<PeriodReport>("get", `${R}PeriodReport`, undefined, { projectId, from, to });

/**
 * While there is network, loads each site's pages onto the phone (today's attendance, the materials list, open tasks
 * and issues, stock, workers), so they open at the site even with no signal. At most every 15 minutes.
 */
let warmedAt = 0;
export async function warmUpSites(projects: ConProject[]) {
  if (Date.now() - warmedAt < 15 * 60000 || likelyOffline()) return;
  warmedAt = Date.now();
  const today = dayKey();
  await Promise.all([getMaterials(), getWorkers(true)]);
  for (const p of projects.filter((x) => x.isActive && x.status !== "Completed").slice(0, 12)) {
    if (likelyOffline()) return;
    await Promise.all([
      getProjectDashboard(p.id), getAttendance(p.id, today), getDailyReport(p.id, today), getStock(p.id),
      getTasks(p.id, "Task", "open"), getTasks(p.id, "Issue", "open"), getPhotos(p.id, { date: today }),
    ]).catch(() => undefined);
  }
}

// ---------------------------------------------------------------- plan (prices as on the website)

export type ConPlan = {
  plan: string;
  cycle: string;
  paid: boolean;
  endDate: string;
  daysLeft: number;
  ended: boolean;
  trialDays: number;
  prices: { monthly: number; yearly: number; yearlySaving: number };
  whatsapp: string;
  isAdmin: boolean;
};
export const getConPlan = () =>
  cachedGet<ConPlan>("Plan", undefined, async () => ({
    plan: "Free trial", cycle: "trial", paid: false, endDate: "", daysLeft: 0, ended: false, trialDays: 30,
    prices: { monthly: 399, yearly: 3990, yearlySaving: 798 }, whatsapp: "918050386769", isAdmin: true,
  }));

// ---------------------------------------------------------------- other site expenses

export type ConExpense = {
  id: number;
  clientRef: string;
  projectId: number;
  project: string;
  expenseDate: string;
  category: string;
  amount: number;
  paidTo?: string | null;
  method?: string | null;
  reference?: string | null;
  note?: string | null;
  createdBy?: string | null;
};
export type ExpenseList = { items: ConExpense[]; total: number; byCategory: { category: string; amount: number; count: number }[]; categories: string[] };
export const EXPENSE_CATEGORIES = ["Machinery", "Transport", "Fuel", "Tools", "Food", "Utilities", "Rent", "Petty cash", "Other"];
export const getExpenses = (params: { projectId?: number; from?: string; to?: string }) =>
  cachedGet<ExpenseList>("Expenses", params, async () => ({ items: [], total: 0, byCategory: [], categories: EXPENSE_CATEGORIES }));
export const deleteExpense = (id: number) => call<{ id: number }>("post", `${R}DeleteExpense`, { id });

// ---------------------------------------------------------------- costs against the budget (admin)

export type CostSite = CostSplit & {
  id: number; name: string; status: string; budget?: number | null; progressPct: number; spent: number; budgetPct?: number | null; left?: number | null;
};
export type CostsAll = { sites: CostSite[]; totals: CostSplit & { budget: number; spent: number; overBudget: number } };
export type CostsSite = CostSplit & {
  project: { id: number; name: string; budget?: number | null; progressPct: number; startDate?: string | null; endDate?: string | null };
  spent: number;
  budgetPct?: number | null;
  left?: number | null;
  byCategory: { category: string; amount: number }[];
  topMaterials: { material: string; amount: number }[];
  bySubcontractor: { name: string; amount: number }[];
  months: (CostSplit & { month: string; total: number })[];
};
export const getCostsAll = () => cachedGet<CostsAll>("Costs");
export const getCostsSite = (projectId: number) => cachedGet<CostsSite>("Costs", { projectId });

// ---------------------------------------------------------------- subcontractors and suppliers (admin)

export type PartyType = "Subcontractor" | "Supplier";
export type Party = { name: string; billed: number; paid: number; due: number; entries: number; sites: string[]; lastDate?: string | null };
export type PartyList = { type: PartyType; items: Party[]; totals: { billed: number; paid: number; due: number } };
export type PartyLine = {
  kind: "bill" | "purchase" | "payment";
  id: number;
  date: string;
  site?: string | null;
  text: string;
  reference?: string | null;
  billed: number;
  paid: number;
  by?: string | null;
};
export type PartyLedger = { type: PartyType; name: string; lines: PartyLine[]; billed: number; paid: number; due: number };
export const getParties = (type: PartyType) => cachedGet<PartyList>("Parties", { type });
export const getPartyLedger = (type: PartyType, name: string) => call<PartyLedger>("get", `${R}PartyLedger`, undefined, { type, name });
export const deletePartyEntry = (kind: "bill" | "payment", id: number) => call<{ id: number }>("post", `${R}DeletePartyEntry`, { id }, { kind });

// ---------------------------------------------------------------- low stock, site location, history

export const setMinStock = (materialId: number, minStock: number | null) =>
  call<{ id: number; minStock?: number | null }>("post", `${R}SetMinStock`, { materialId, minStock });
export const setSiteLocation = (projectId: number, lat: number | null, lng: number | null) =>
  call<{ id: number }>("post", `${R}SetSiteLocation`, { projectId, lat, lng });

export type ConChange = { id: number; entity: string; action: string; detail?: string | null; changedAt: string; by?: string | null; site?: string | null };
export const getHistory = (projectId?: number, days = 30) => call<ConChange[]>("get", `${R}History`, undefined, { projectId, days });
