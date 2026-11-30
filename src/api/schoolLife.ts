/**
 * Leave requests, class timetable, school calendar, homework photos and parent messages
 * (school server: server/school-life.mjs). Same calls as the website.
 */
import * as FileSystem from "expo-file-system/legacy";
import { SCHOOL_SITE, schoolHttp } from "./school";

const s = (sid: string) => `/schools/${encodeURIComponent(sid)}`;

export type LeaveStatus = "Pending" | "Approved" | "Rejected" | "Cancelled";
export interface Leave {
  id: string;
  schoolId?: string;
  studentId: string;
  studentName: string;
  className: string;
  section: string;
  parentName: string;
  from: string;
  to: string;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
}
export interface Period {
  name: string;
  start: string;
  end: string;
  break?: boolean;
}
export type TimetableCell = { subject: string; teacher: string } | null;
export type TimetableGrid = Record<string, TimetableCell[]>;
export interface Timetable {
  periods: Period[];
  days: string[];
  classes: Record<string, TimetableGrid>;
  theme?: string;
}
export interface ParentTimetable {
  schoolId: string;
  studentId: string;
  studentName: string;
  className: string;
  section: string;
  periods: Period[];
  days: string[];
  grid: TimetableGrid | null;
  theme?: string;
}
export type CalendarType = "holiday" | "event" | "exam" | "ptm" | "closed";
export interface CalendarEvent {
  id: string;
  date: string;
  endDate: string;
  title: string;
  type: CalendarType;
  classes: string[];
  note: string;
  schoolId?: string;
  children?: string[];
}
export const CALENDAR_TYPES: { id: CalendarType; label: string; emoji: string; color: string }[] = [
  { id: "holiday", label: "Holiday", emoji: "🎉", color: "#16a34a" },
  { id: "event", label: "Event", emoji: "🎈", color: "#64748b" },
  { id: "exam", label: "Exam", emoji: "📝", color: "#7c3aed" },
  { id: "ptm", label: "Parent meeting", emoji: "👪", color: "#0ea5e9" },
  { id: "closed", label: "School closed", emoji: "🏫", color: "#dc2626" },
];
export interface Submission {
  id: string;
  circularId: string;
  title: string;
  studentId: string;
  studentName: string;
  className: string;
  section: string;
  fileId: string;
  note: string;
  submittedAt: string;
  seenAt: string;
  seenBy: string;
  comment: string;
  schoolId?: string;
}
export interface Message {
  id: string;
  studentId: string;
  from: "parent" | "staff";
  byName: string;
  text: string;
  at: string;
}
export interface ThreadSummary {
  count: number;
  last: { text: string; from: "parent" | "staff"; at: string; byName: string } | null;
  unreadForParent: number;
  unreadForStaff: number;
}
export interface StaffThread extends ThreadSummary {
  studentId: string;
  studentName: string;
  className: string;
  section: string;
  parentName: string;
  parentPhone: string;
}
export interface ParentThread extends ThreadSummary {
  schoolId: string;
  studentId: string;
  studentName: string;
  className: string;
  section: string;
  messages: Message[];
}

// ---------------- leave
export const staffLeaves = async (sid: string) => (await schoolHttp.get<{ items: Leave[] }>(`${s(sid)}/leaves`)).data.items;
export const decideLeave = async (sid: string, id: string, status: "Approved" | "Rejected", note: string) =>
  (await schoolHttp.patch<{ item: Leave; marked: number }>(`${s(sid)}/leaves/${encodeURIComponent(id)}`, { status, note })).data;
export const parentLeaves = async () => (await schoolHttp.get<{ items: Leave[] }>("/parent/leaves")).data.items;
export const askLeave = async (b: { schoolId: string; studentId: string; from: string; to: string; reason: string }) => (await schoolHttp.post<{ item: Leave }>("/parent/leaves", b)).data.item;
export const cancelLeave = async (sid: string, id: string) => {
  await schoolHttp.delete(`/parent/leaves/${encodeURIComponent(sid)}/${encodeURIComponent(id)}`);
};

// ---------------- timetable
export const staffTimetable = async (sid: string) => (await schoolHttp.get<{ timetable: Timetable }>(`${s(sid)}/timetable`)).data.timetable;
export const saveTimetable = async (sid: string, t: Timetable) => (await schoolHttp.put<{ timetable: Timetable }>(`${s(sid)}/timetable`, t)).data.timetable;
export const parentTimetable = async () => (await schoolHttp.get<{ items: ParentTimetable[] }>("/parent/timetable")).data.items;

// ---------------- calendar
export const staffCalendar = async (sid: string) => (await schoolHttp.get<{ items: CalendarEvent[] }>(`${s(sid)}/calendar`)).data.items;
export const addEvent = async (sid: string, e: Partial<CalendarEvent>) => (await schoolHttp.post<{ item: CalendarEvent }>(`${s(sid)}/calendar`, e)).data.item;
export const updateEvent = async (sid: string, id: string, e: Partial<CalendarEvent>) => (await schoolHttp.patch<{ item: CalendarEvent }>(`${s(sid)}/calendar/${encodeURIComponent(id)}`, e)).data.item;
export const deleteEvent = async (sid: string, id: string) => {
  await schoolHttp.delete(`${s(sid)}/calendar/${encodeURIComponent(id)}`);
};
export const parentCalendar = async () => (await schoolHttp.get<{ items: CalendarEvent[] }>("/parent/calendar")).data.items;

// ---------------- homework photos
export const staffSubmissions = async (sid: string, circularId?: string) =>
  (await schoolHttp.get<{ items: Submission[] }>(`${s(sid)}/submissions`, { params: circularId ? { circularId } : {} })).data.items;
export const markSeen = async (sid: string, id: string, comment: string) => (await schoolHttp.patch<{ item: Submission }>(`${s(sid)}/submissions/${encodeURIComponent(id)}`, { comment })).data.item;
export const parentSubmissions = async () => (await schoolHttp.get<{ items: Submission[] }>("/parent/submissions")).data.items;
export const submitHomework = async (b: { schoolId: string; studentId: string; circularId: string; data: string; note: string }) =>
  (await schoolHttp.post<{ item: Submission }>("/parent/submissions", b, { timeout: 60000 })).data.item;
/** A homework photo, downloaded with the sign-in, as a local file URI for <Image>. */
export async function lifePhoto(sid: string, fileId: string, token: string): Promise<string | null> {
  try {
    const target = `${FileSystem.cacheDirectory ?? ""}hw-${fileId}`;
    const info = await FileSystem.getInfoAsync(target);
    if (info.exists) return target;
    const r = await FileSystem.downloadAsync(`${SCHOOL_SITE}/api${s(sid)}/life-files/${encodeURIComponent(fileId)}`, target, { headers: { Authorization: `Bearer ${token}` } });
    return r.status === 200 ? r.uri : null;
  } catch {
    return null;
  }
}

// ---------------- messages
export const staffThreads = async (sid: string) => (await schoolHttp.get<{ items: StaffThread[]; unread: number }>(`${s(sid)}/messages`)).data;
export const staffThread = async (sid: string, studentId: string) =>
  (await schoolHttp.get<{ messages: Message[]; student: { id: string; name: string; className: string; section: string; parentName: string; parentPhone: string } | null }>(`${s(sid)}/messages/${encodeURIComponent(studentId)}`)).data;
export const staffReply = async (sid: string, studentId: string, text: string) => (await schoolHttp.post<{ item: Message }>(`${s(sid)}/messages/${encodeURIComponent(studentId)}`, { text })).data.item;
export const parentThreads = async () => (await schoolHttp.get<{ items: ParentThread[] }>("/parent/messages")).data.items;
export const parentSend = async (b: { schoolId: string; studentId: string; text: string }) => (await schoolHttp.post<{ item: Message }>("/parent/messages", b)).data.item;
export const parentMarkRead = async (schoolId: string, studentId: string) => {
  await schoolHttp.post("/parent/messages/read", { schoolId, studentId });
};

// ---------------- staff bell counts
export const lifeCounts = async (sid: string) => (await schoolHttp.get<{ leaves: number; messages: number; submissions: number }>(`${s(sid)}/life-counts`)).data;
