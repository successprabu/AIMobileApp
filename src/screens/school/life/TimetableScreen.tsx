import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { ActivityIndicator, Text, TextInput } from "react-native-paper";
import { schoolError } from "../../../api/school";
import { getSettings, staffMembers } from "../../../api/schoolErp";
import { parentTimetable, saveTimetable, staffTimetable, type ParentTimetable, type Period, type Timetable, type TimetableGrid } from "../../../api/schoolLife";
import { useSchoolAuth } from "../../../context/SchoolAuthContext";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Notice, PillButton } from "../../../components/ui/AuthUi";
import Sheet from "../../../components/ui/Sheet";
import { Chips, SCHOOL_GREEN, Section, ui } from "../schoolUi";
import { TimetableTable, todayName, useMyChildren } from "./lifeUi";
import { saveTemplate, type PosterTemplate } from "../../../api/schoolFun";
import { PosterFrame, RainbowText, themeOf, useCatalog } from "../fun/Poster";
import { TemplateRow, ThemeRow } from "../fun/Pickers";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEFAULT_PERIODS: Period[] = [
  { name: "1", start: "09:00", end: "09:45" },
  { name: "2", start: "09:45", end: "10:30" },
  { name: "Break", start: "10:30", end: "10:45", break: true },
  { name: "3", start: "10:45", end: "11:30" },
  { name: "4", start: "11:30", end: "12:15" },
  { name: "Lunch", start: "12:15", end: "13:00", break: true },
  { name: "5", start: "13:00", end: "13:45" },
  { name: "6", start: "13:45", end: "14:30" },
  { name: "7", start: "14:30", end: "15:15" },
];

/** Today's periods as a simple list (first thing a parent or teacher wants). */
function TodayCard({ periods, grid }: { periods: Period[]; grid: TimetableGrid | null }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const d = todayName();
  const row = grid?.[d];
  if (!row) return null;
  return (
    <Section icon="calendar-today" title={`📚 Today (${d})`}>
      {periods.map((p, i) =>
        p.break ? null : (
          <Text key={i} style={{ color: c.text }}>
            <Text style={{ color: c.textMuted }}>{p.start} </Text>
            {row[i]?.subject ?? "—"}
            {row[i]?.teacher ? <Text style={{ color: c.textMuted }}> · {row[i]?.teacher}</Text> : null}
          </Text>
        ),
      )}
    </Section>
  );
}

/** Class timetable. Parents: their child's class. Staff: any class; with settings access, tap a period to change it. */
export default function TimetableScreen() {
  const { school } = useSchoolAuth();
  return school?.user.role === "parent" ? <ParentTimetableView /> : <StaffTimetableView />;
}

function ParentTimetableView() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { child, picker, loading } = useMyChildren();
  const cat = useCatalog();
  const [items, setItems] = useState<ParentTimetable[]>([]);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    void parentTimetable()
      .then(setItems)
      .catch(() => undefined)
      .finally(() => setBusy(false));
  }, []);
  if (loading || busy) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  const t = items.find((x) => x.studentId === child?.student.id);
  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap}>
      {picker}
      {t?.grid ? (
        <>
          <TodayCard periods={t.periods} grid={t.grid} />
          <PosterFrame theme={themeOf(cat, t.theme || "rainbow")} footer="Learn • Play • Grow" still>
            <RainbowText text={`Class ${t.className} ${t.section}`.trim()} size={24} />
            <View style={{ backgroundColor: "rgba(255,255,255,0.9)", borderRadius: 14, padding: 6, marginTop: 8 }}>
              <TimetableTable periods={t.periods} days={t.days} grid={t.grid} />
            </View>
          </PosterFrame>
        </>
      ) : (
        <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 30 }}>📚 The timetable for {child?.student.className ?? "this class"} is not added yet.</Text>
      )}
    </ScrollView>
  );
}

function StaffTimetableView() {
  const { school } = useSchoolAuth();
  const sid = school?.user.schoolId ?? "";
  const canEdit = school?.user.role === "superadmin" || !!school?.permissions.includes("settings.manage");
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [tt, setTt] = useState<Timetable>({ periods: DEFAULT_PERIODS, days: DAYS, classes: {} });
  const [classes, setClasses] = useState<string[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [staff, setStaff] = useState<string[]>([]);
  const [cls, setCls] = useState("");
  const [sec, setSec] = useState("");
  const [edit, setEdit] = useState<{ day: string; i: number; subject: string; teacher: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const cat = useCatalog();
  const [tplV, setTplV] = useState(0);
  const applyTemplate = (p: PosterTemplate) => {
    if (!p.periods?.length) return;
    // Keep each class's subjects by period position; extra periods start empty.
    setTt((t) => ({ ...t, periods: p.periods ?? t.periods, days: p.days?.length ? p.days : t.days, theme: p.theme || t.theme }));
    setDirty(true);
    setNote({ kind: "success", text: `🕘 Periods set from "${p.name}". Check the subjects, then save.` });
  };
  const saveAsTemplate = async () => {
    try {
      await saveTemplate(sid, { kind: "timetable", name: `${school?.schoolName ?? "School"} periods`.slice(0, 60), theme: tt.theme || "rainbow", periods: tt.periods, days: tt.days });
      setTplV((v) => v + 1);
      setNote({ kind: "success", text: "⭐ Period plan saved as a school template." });
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not save the template.") });
    }
  };

  useEffect(() => {
    void (async () => {
      try {
        const [t, st] = await Promise.all([staffTimetable(sid), getSettings(sid)]);
        setTt(t.periods?.length ? { ...t, days: t.days?.length ? t.days : DAYS } : { ...t, periods: DEFAULT_PERIODS, days: DAYS });
        setClasses(st.settings.classes);
        setSections(st.settings.sections);
        setSubjects(st.settings.subjects);
        setCls(st.settings.classes[0] ?? "");
        void staffMembers(sid).then((l) => setStaff(l.map((x) => x.name))).catch(() => undefined);
      } catch (e) {
        setNote({ kind: "error", text: schoolError(e, "Could not load the timetable.") });
      } finally {
        setLoading(false);
      }
    })();
  }, [sid]);

  const key = `${cls}|${sec}`;
  const grid = tt.classes[key] ?? null;
  const shownGrid = useMemo(() => tt.classes[key] ?? tt.classes[`${cls}|`] ?? null, [tt, key, cls]);

  const setCell = (day: string, i: number, subject: string, teacher: string) => {
    setTt((t) => {
      const g: TimetableGrid = JSON.parse(JSON.stringify(t.classes[key] ?? t.classes[`${cls}|`] ?? {}));
      for (const d of t.days) g[d] = g[d] ?? t.periods.map(() => null);
      g[day][i] = subject ? { subject, teacher } : null;
      return { ...t, classes: { ...t.classes, [key]: g } };
    });
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      setTt(await saveTimetable(sid, tt));
      setDirty(false);
      setNote({ kind: "success", text: "📚 Timetable saved." });
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not save.") });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap}>
      {note ? <Notice kind={note.kind} text={note.text} /> : null}
      <Chips items={classes} value={cls} onChange={setCls} label={(k) => `${k}${Object.keys(tt.classes).some((x) => x.startsWith(`${k}|`)) ? " ✓" : ""}`} color={SCHOOL_GREEN} />
      {sections.length ? <Chips items={["", ...sections]} value={sec} onChange={setSec} label={(s) => s || "All sections"} color={SCHOOL_GREEN} /> : null}
      <TodayCard periods={tt.periods} grid={shownGrid} />
      <Text style={[ui.label, { color: c.text }]}>
        Week · {cls} {sec}
        {!grid && shownGrid && sec ? " (same as all sections)" : ""}
      </Text>
      <TimetableTable
        periods={tt.periods}
        days={tt.days}
        grid={shownGrid}
        onCell={canEdit ? (day, i) => setEdit({ day, i, subject: shownGrid?.[day]?.[i]?.subject ?? "", teacher: shownGrid?.[day]?.[i]?.teacher ?? "" }) : undefined}
      />
      {canEdit ? (
        <>
          <Text style={[ui.label, { color: c.text }]}>✨ Period plan templates</Text>
          <TemplateRow kind="timetable" cat={cat} onPick={applyTemplate} version={tplV} />
          <Text style={[ui.label, { color: c.text }]}>🎨 Look for parents</Text>
          <ThemeRow cat={cat} value={tt.theme ?? ""} onChange={(id) => { setTt((t) => ({ ...t, theme: id })); setDirty(true); }} />
          <Text onPress={() => void saveAsTemplate()} style={{ color: SCHOOL_GREEN, fontWeight: "700", marginTop: 8 }}>⭐ Save these periods as a school template</Text>
          <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 8 }}>Tap a period to set the subject and teacher. Change period times on the website (Class timetable).</Text>
          <PillButton label={dirty ? "Save timetable" : "Saved"} icon="content-save-outline" color={SCHOOL_GREEN} onPress={() => void save()} loading={saving} disabled={saving || !dirty} style={{ marginTop: 12 }} />
        </>
      ) : null}

      <Sheet visible={!!edit} title={edit ? `${edit.day} · period ${tt.periods[edit.i]?.name ?? ""}` : ""} onClose={() => setEdit(null)}>
        {edit ? (
          <>
            <Text style={[ui.label, { color: c.text, marginTop: 0 }]}>Subject</Text>
            <Chips items={["", ...subjects]} value={edit.subject} onChange={(v) => setEdit({ ...edit, subject: v })} label={(v) => v || "— Free —"} color={SCHOOL_GREEN} />
            <Text style={[ui.label, { color: c.text }]}>Teacher</Text>
            {staff.length ? <Chips items={staff} value={edit.teacher} onChange={(v) => setEdit({ ...edit, teacher: v })} color={SCHOOL_GREEN} /> : null}
            <TextInput mode="outlined" dense value={edit.teacher} onChangeText={(v) => setEdit({ ...edit, teacher: v })} placeholder="Teacher name" style={{ marginTop: 6 }} activeOutlineColor={SCHOOL_GREEN} />
            <PillButton
              label="Done"
              icon="check"
              color={SCHOOL_GREEN}
              onPress={() => {
                setCell(edit.day, edit.i, edit.subject, edit.teacher.trim());
                setEdit(null);
              }}
              style={{ marginTop: 14 }}
            />
          </>
        ) : null}
      </Sheet>
    </ScrollView>
  );
}
