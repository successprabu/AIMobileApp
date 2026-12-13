/**
 * Things the app does in the background, with no screen of its own:
 *  - School push notifications: register this phone after a School sign-in; a tap opens the School app.
 *  - Update check (APK installs): once a day, tell the user when a newer version is on GitHub.
 */
import { useEffect, useRef } from "react";
import { Alert, Linking, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import * as Notifications from "expo-notifications";
import { useSchoolAuth } from "./context/SchoolAuthContext";
import { registerSchoolPush } from "./school/push";
import { useAuth } from "./context/AuthContext";
import { registerMySuccessPush } from "./push/mysuccessPush";
import { openSchoolScreen } from "./school/schoolMenu";
import { navigationRef } from "./navigation/navRef";
import { useAppTheme } from "./hooks/useAppTheme";

const RELEASES = "https://api.github.com/repos/successprabu/AIMobileApp/releases/latest";
const DOWNLOAD = "https://mysuccessai.in/download-app";
const CHECKED_KEY = "updateCheckedAt";

/** "1.0.27" > "1.0.26" */
function newer(a: string, b: string): boolean {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

async function checkForUpdate() {
  if (Platform.OS !== "android") return;
  const current = Application.nativeApplicationVersion;
  if (!current || current === "1.0.0") return; // local development build
  const last = Number(await AsyncStorage.getItem(CHECKED_KEY)) || 0;
  if (Date.now() - last < 20 * 3600 * 1000) return;
  await AsyncStorage.setItem(CHECKED_KEY, String(Date.now()));
  const r = await fetch(RELEASES, { headers: { Accept: "application/vnd.github+json" } });
  if (!r.ok) return;
  const tag = String(((await r.json()) as { tag_name?: string }).tag_name ?? "").replace(/^android-v/, "");
  if (!/^\d+\.\d+\.\d+$/.test(tag) || !newer(tag, current)) return;
  Alert.alert("Update available", `Version ${tag} of My Success is ready (you have ${current}).`, [
    { text: "Later", style: "cancel" },
    { text: "Update", onPress: () => void Linking.openURL(DOWNLOAD) },
  ]);
}

export default function AppServices() {
  const { school, setActiveApp, activeApp } = useSchoolAuth();
  const registeredFor = useRef<string | null>(null);
  const { user } = useAuth();
  const msRegistered = useRef<string | null>(null);

  // Product colours inside the app: Mahal maroon, Construction orange, DigiMoi the brand pink.
  const { setAccent } = useAppTheme();
  const type = user?.userType ?? "";
  const accent = activeApp === "school" ? null : type === "MU" || type === "MS" ? "mahal" : type === "CU" || type === "CS" ? "construction" : null;
  useEffect(() => setAccent(accent), [accent, setAccent]);

  // DigiMoi / Mahal: register once per signed-in account.
  useEffect(() => {
    const key = user ? String(user.userName ?? user.token ?? "") : null;
    if (!user?.token || !key) {
      msRegistered.current = null;
      return;
    }
    if (msRegistered.current === key) return;
    msRegistered.current = key;
    void registerMySuccessPush(user.token);
  }, [user]);

  useEffect(() => {
    void checkForUpdate().catch(() => undefined);
  }, []);

  // Register once per School sign-in (after the temporary password is changed).
  useEffect(() => {
    if (!school || school.user.mustChangePassword) {
      registeredFor.current = null;
      return;
    }
    if (registeredFor.current === school.token) return;
    registeredFor.current = school.token;
    void registerSchoolPush();
  }, [school]);

  // Tapping a school notification opens the School part of the app.
  useEffect(() => {
    const open = (r: Notifications.NotificationResponse | null) => {
      const data = r?.notification.request.content.data as
        | { schoolId?: string; app?: string; screen?: string; projectId?: string; date?: string; kind?: string; postId?: string; streamId?: string }
        | undefined;
      if (data?.schoolId && school) {
        void setActiveApp("school");
        // Open the matching school screen once the School part has mounted.
        const parent = school.user.role === "parent";
        const target: Record<string, [string, object?]> = {
          food: ["SchoolFood"],
          wishes: ["SchoolHome", { section: "top", at: Date.now() }],
          notices: parent ? ["SchoolHome", { section: "notices", at: Date.now() }] : ["SchoolPost"],
          calendar: ["SchoolCalendar"],
          leaves: parent ? ["ParentLeave"] : ["SchoolLeaves"],
          messages: parent ? ["ParentMessages"] : ["SchoolMessages"],
          fees: parent ? ["SchoolHome", { section: "fees", at: Date.now() }] : ["SchoolFees"],
          bus: ["SchoolHome", { section: "bus", at: Date.now() }],
          attendance: parent ? ["SchoolHome", { section: "attendance", at: Date.now() }] : ["SchoolAttendance"],
          dashboard: parent ? ["SchoolHome"] : ["SchoolDashboard"],
          quizzes: parent ? ["ParentTests"] : ["SchoolHome"],
          payslips: ["SchoolHome"],
          enquiries: ["SchoolAdmissions"],
          applications: ["SchoolAdmissions"],
        };
        const t = data.screen ? target[data.screen] : undefined;
        if (t) setTimeout(() => openSchoolScreen(t[0], t[1]), 900);
      }
      else if (data?.app === "mysuccess" && user) {
        // DigiMoi guest entry or Mahal booking request: open that list. Support reply: open Help & support.
        void setActiveApp("mysuccess");
        // Construction: the daily report or the task / issue list of that project. Community: the commented post.
        const projectId = Number(data.projectId) || 0;
        const con: [string, object] | null =
          data.screen === "con-report" && projectId ? ["ConDailyReport", { projectId, date: data.date }]
          : data.screen === "con-project" && projectId ? ["ConProject", { projectId }]
          : data.screen === "con-attendance" && projectId ? ["ConAttendance", { projectId, date: data.date }]
          : data.screen === "con-expenses" && projectId ? ["ConExpenses", { projectId }]
          : data.screen === "con-costs" ? ["ConCosts", projectId ? { projectId } : {}]
          : data.screen === "con-home" ? ["Dashboard", {}]
          : data.screen === "con-tasks" && projectId ? ["ConTasks", { projectId, kind: data.kind === "Issue" ? "Issue" : "Task" }]
          : data.screen === "social-post" && Number(data.postId) ? ["Post", { postId: Number(data.postId) }]
          // Live video ("X is live", or a report for the super admin).
          : data.screen === "live" ? (Number(data.streamId) ? ["LiveWatch", { ids: [Number(data.streamId)] }] : ["Live", {}])
          : null;
        const screen = data.screen === "guest-entries" ? "GuestEntries" : data.screen === "mahal-bookings" ? "MahalBookings" : data.screen === "support" ? "Help" : data.screen === "moi-return" ? "MoiReturn"
          // Plan ending soon (PlanEndingReminderJob): the product's plan screen.
          : data.screen === "moi-plans" ? "MoiPlans" : data.screen === "con-plan" ? "ConPlan" : data.screen === "mahal-plan" ? "MahalPlan"
          : con?.[0] ?? null;
        if (screen) {
          setTimeout(() => {
            if (navigationRef.isReady())
              (navigationRef as unknown as { navigate: (n: string, p?: object) => void }).navigate("Home", { screen, params: con?.[1] });
          }, 700);
        }
      }
    };
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [school, user, setActiveApp]);

  return null;
}
