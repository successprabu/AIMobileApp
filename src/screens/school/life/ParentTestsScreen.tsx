import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text } from "react-native-paper";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { schoolError } from "../../../api/school";
import { parentQuizzes, startQuiz, submitQuiz, type ParentQuiz, type QuizPaper, type QuizResult } from "../../../api/schoolTests";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Notice, PillButton } from "../../../components/ui/AuthUi";
import { SCHOOL_GREEN, Section, ui } from "../schoolUi";
import { useMyChildren } from "./lifeUi";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const saveKey = (q: ParentQuiz) => `school.quiz.${q.schoolId}.${q.id}.${q.studentId}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const mmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

type Running = { quiz: ParentQuiz; paper: QuizPaper; answers: (number | null)[]; at: number };

/** Parent app: the child's online tests — answer, see the marks, and review right answers when the teacher allows. */
export default function ParentTestsScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { child, picker, loading } = useMyChildren();
  const [items, setItems] = useState<ParentQuiz[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "error" | "success" | "info"; text: string } | null>(null);
  const [run, setRun] = useState<Running | null>(null);
  const [shown, setShown] = useState<{ quiz: ParentQuiz; result: QuizResult } | null>(null);
  const [now, setNow] = useState(Date.now());
  const sending = useRef(false);

  const load = useCallback(async () => {
    try {
      setItems(await parentQuizzes());
    } catch (e) {
      setNote({ kind: "error", text: schoolError(e, "Could not load tests.") });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  // Clock for the timer.
  useEffect(() => {
    if (!run) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [run]);

  // Keep answers on the phone so closing the app by mistake does not lose them.
  useEffect(() => {
    if (run) void AsyncStorage.setItem(saveKey(run.quiz), JSON.stringify(run.answers)).catch(() => undefined);
  }, [run]);

  const submit = useCallback(
    async (r: Running, auto = false) => {
      if (sending.current) return;
      sending.current = true;
      setBusy(true);
      try {
        const result = await submitQuiz(r.quiz.schoolId, r.quiz.id, r.quiz.studentId, r.answers);
        await AsyncStorage.removeItem(saveKey(r.quiz)).catch(() => undefined);
        setRun(null);
        setShown({ quiz: r.quiz, result });
        setNote(auto ? { kind: "info", text: "⏰ Time is up — the answers were sent." } : null);
        void load();
      } catch (e) {
        setNote({ kind: "error", text: schoolError(e, "Could not send the answers. Check the internet and try again.") });
      } finally {
        sending.current = false;
        setBusy(false);
      }
    },
    [load],
  );

  // Time up: send automatically.
  const left = run ? Date.parse(run.paper.endsAt) - now : 0;
  useEffect(() => {
    if (run && left <= 0) void submit(run, true);
  }, [run, left, submit]);

  // Android back button during a test asks first.
  useEffect(() => {
    if (!run) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      Alert.alert("Leave the test?", "Your answers are kept on this phone, but the timer keeps running.", [
        { text: "Stay", style: "cancel" },
        { text: "Leave", style: "destructive", onPress: () => setRun(null) },
      ]);
      return true;
    });
    return () => sub.remove();
  }, [run]);

  const open = async (q: ParentQuiz) => {
    if (q.state === "done" || q.state === "missed") {
      if (q.result?.submittedAt) setShown({ quiz: q, result: q.result });
      return;
    }
    const go = async () => {
      setBusy(true);
      setNote(null);
      try {
        const paper = await startQuiz(q.schoolId, q.id, q.studentId);
        let answers: (number | null)[] = paper.questions.map(() => null);
        const saved = await AsyncStorage.getItem(saveKey(q)).catch(() => null);
        if (saved) {
          const a = JSON.parse(saved) as (number | null)[];
          if (Array.isArray(a) && a.length === answers.length) answers = a;
        }
        setNow(Date.now());
        setRun({ quiz: q, paper, answers, at: 0 });
      } catch (e) {
        setNote({ kind: "error", text: schoolError(e, "Could not open the test.") });
        void load();
      } finally {
        setBusy(false);
      }
    };
    if (q.state === "started") return void go();
    Alert.alert(q.title, `${q.questionCount} questions · ${q.totalMarks} marks\nTime: ${q.durationMin} minutes. The timer starts now and cannot be paused.`, [
      { text: "Not now", style: "cancel" },
      { text: "Start", onPress: () => void go() },
    ]);
  };

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }

  // ---------------- answering
  if (run) {
    const q = run.paper.questions[run.at];
    const done = run.answers.filter((a) => a !== null).length;
    const setAnswer = (i: number) => setRun({ ...run, answers: run.answers.map((a, j) => (j === run.at ? i : a)) });
    const low = left < 60_000;
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <View style={[styles.bar, { borderColor: c.border, backgroundColor: c.surface }]}>
          <Text style={{ color: c.text, fontWeight: "800", flex: 1 }} numberOfLines={1}>
            {run.quiz.title}
          </Text>
          <Text style={[styles.timer, { color: low ? "#dc2626" : SCHOOL_GREEN, backgroundColor: low ? "#fee2e2" : "#d1fae5" }]}>⏱ {mmss(left)}</Text>
        </View>
        <ScrollView contentContainerStyle={ui.wrap}>
          {note ? <Notice kind={note.kind} text={note.text} /> : null}
          <View style={styles.dots}>
            {run.paper.questions.map((_, i) => (
              <Pressable
                key={i}
                onPress={() => setRun({ ...run, at: i })}
                style={[styles.dot, { borderColor: i === run.at ? SCHOOL_GREEN : c.border, backgroundColor: run.answers[i] !== null ? "#d1fae5" : c.surface }]}
              >
                <Text style={{ color: c.text, fontSize: 12, fontWeight: i === run.at ? "800" : "500" }}>{i + 1}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ color: c.textMuted, marginBottom: 4 }}>
            Question {run.at + 1} of {run.paper.questions.length} · {q.marks} mark{q.marks === 1 ? "" : "s"}
          </Text>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "700", marginBottom: 12 }}>{q.text}</Text>
          {q.options.map((o, i) => {
            const on = run.answers[run.at] === i;
            return (
              <Pressable key={i} onPress={() => setAnswer(i)} style={[styles.option, { borderColor: on ? SCHOOL_GREEN : c.border, backgroundColor: on ? "#ecfdf5" : c.surface }]}>
                <Text style={[styles.letter, { backgroundColor: on ? SCHOOL_GREEN : c.border, color: on ? "#fff" : c.text }]}>{LETTERS[i]}</Text>
                <Text style={{ color: on ? "#065f46" : c.text, flex: 1, fontSize: 16 }}>{o}</Text>
              </Pressable>
            );
          })}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
            <PillButton label="Back" icon="chevron-left" variant="outline" color={SCHOOL_GREEN} disabled={run.at === 0} onPress={() => setRun({ ...run, at: run.at - 1 })} style={{ flex: 1 }} />
            {run.at < run.paper.questions.length - 1 ? (
              <PillButton label="Next" icon="chevron-right" color={SCHOOL_GREEN} onPress={() => setRun({ ...run, at: run.at + 1 })} style={{ flex: 1 }} />
            ) : (
              <PillButton
                label="Submit"
                icon="send"
                color={SCHOOL_GREEN}
                loading={busy}
                disabled={busy}
                onPress={() =>
                  Alert.alert("Submit the test?", done < run.answers.length ? `${run.answers.length - done} question(s) are not answered.` : "All questions are answered.", [
                    { text: "Check again", style: "cancel" },
                    { text: "Submit", onPress: () => void submit(run) },
                  ])
                }
                style={{ flex: 1 }}
              />
            )}
          </View>
          <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 10 }}>
            {done} of {run.answers.length} answered
          </Text>
        </ScrollView>
      </View>
    );
  }

  // ---------------- result
  if (shown) {
    const r = shown.result;
    return (
      <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap}>
        {note ? <Notice kind={note.kind} text={note.text} /> : null}
        <View style={[styles.score, { backgroundColor: "#ecfdf5", borderColor: "#a7f3d0" }]}>
          <Text style={{ fontSize: 40 }}>{(r.percent ?? 0) >= 80 ? "🏆" : (r.percent ?? 0) >= 50 ? "👏" : "💪"}</Text>
          <Text style={{ color: "#065f46", fontSize: 28, fontWeight: "900" }}>
            {r.score} / {r.total}
          </Text>
          <Text style={{ color: "#065f46" }}>
            {shown.quiz.title} · {r.percent}% · {r.correct} right
          </Text>
        </View>
        {r.answersLater ? <Notice kind="info" text={`Right answers will show here after the test closes (${when(shown.quiz.closesAt)}).`} /> : null}
        {r.review?.map((x, i) => (
          <View key={i} style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={{ color: c.text, fontWeight: "700" }}>
              {i + 1}. {x.text}
            </Text>
            {x.options.map((o, j) => {
              const right = j === x.answer;
              const wrongPick = j === x.chosen && !right;
              return (
                <Text key={j} style={{ color: right ? "#15803d" : wrongPick ? "#dc2626" : c.textMuted, fontWeight: right || wrongPick ? "700" : "400" }}>
                  {right ? "✅" : wrongPick ? "❌" : "▫️"} {LETTERS[j]}. {o}
                </Text>
              );
            })}
            {x.chosen === null ? <Text style={{ color: c.textMuted, fontSize: 12 }}>Not answered</Text> : null}
          </View>
        ))}
        <PillButton label="All tests" icon="format-list-bulleted" variant="outline" color={SCHOOL_GREEN} onPress={() => (setShown(null), setNote(null))} style={{ marginTop: 10 }} />
      </ScrollView>
    );
  }

  // ---------------- list
  const mine = items.filter((q) => q.studentId === child?.student.id);
  const tone = { open: SCHOOL_GREEN, started: "#d97706", done: "#2563eb", missed: "#64748b" } as const;
  const label = { open: "Start", started: "Continue", done: "Done", missed: "Missed" } as const;
  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={ui.wrap} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {picker}
      {note ? <Notice kind={note.kind} text={note.text} /> : null}
      <Section icon="clipboard-check-outline" title={`📝 Online tests for ${child?.student.name.split(" ")[0] ?? ""}`}>
        <Text style={{ color: c.textMuted }}>Let your child answer on their own. The timer starts when you press Start.</Text>
      </Section>
      {busy ? <ActivityIndicator color={SCHOOL_GREEN} style={{ marginVertical: 8 }} /> : null}
      {mine.map((q) => (
        <Pressable key={`${q.id}-${q.studentId}`} onPress={() => void open(q)} style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{ color: c.text, fontWeight: "800", flex: 1 }}>{q.title}</Text>
            <Text style={[styles.badge, { color: tone[q.state], backgroundColor: `${tone[q.state]}1f` }]}>
              {q.state === "done" && q.result?.percent !== null && q.result?.percent !== undefined ? `${q.result.score}/${q.result.total}` : label[q.state]}
            </Text>
          </View>
          <Text style={{ color: c.textMuted, fontSize: 13 }}>
            {q.subject ? `${q.subject} · ` : ""}
            {q.questionCount} questions · {q.durationMin} min
          </Text>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>{q.state === "open" || q.state === "started" ? `Answer before ${when(q.closesAt)}` : `Closed ${when(q.closesAt)}`}</Text>
          {q.instructions ? <Text style={{ color: c.text, fontSize: 13 }}>{q.instructions}</Text> : null}
        </Pressable>
      ))}
      {!mine.length ? <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 16 }}>No online tests yet. You will get a notification when the teacher posts one.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1 },
  timer: { fontWeight: "900", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, overflow: "hidden", fontVariant: ["tabular-nums"] },
  dots: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 14 },
  dot: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 2, borderRadius: 14, padding: 14, marginBottom: 10 },
  letter: { width: 30, height: 30, borderRadius: 15, textAlign: "center", textAlignVertical: "center", lineHeight: 30, fontWeight: "800", overflow: "hidden" },
  card: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8, gap: 3 },
  score: { alignItems: "center", padding: 18, borderRadius: 18, borderWidth: 1, marginBottom: 12, gap: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, fontWeight: "800", fontSize: 12, overflow: "hidden" },
});
