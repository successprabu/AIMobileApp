import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, IconButton, Searchbar, Snackbar, Text, TextInput } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { dayKey, getAttendance, newRef, type AttStatus, type AttendanceDay } from "../../api/construction";
import { pendingAttendance, pendingWorkers, saveCon } from "../../construction/conQueue";
import { formatInr } from "../../utils/formatCurrency";
import Sheet from "../../components/ui/Sheet";
import { CON, Card, DayBar, Empty, OfflineNote, SyncStrip, styles } from "../../components/construction/ConUi";
import { useCheer } from "../../components/construction/Cheer";
import ConProjectNav from "../../components/construction/ConProjectNav";
import ConPhotos from "../../components/construction/ConPhotos";
import { useAuth } from "../../context/AuthContext";
import { currentSpot, distanceText } from "../../construction/location";

type Row = {
  key: string;
  workerId: number;
  workerClientRef?: string;
  name: string;
  trade?: string | null;
  dailyWage: number;
  status: AttStatus | null;
  otHours: number;
  /** Added on this phone, not on the server yet. */
  local?: boolean;
};

const MARKS: { id: AttStatus; label: string; color: string }[] = [
  { id: "P", label: "Present", color: CON.green },
  { id: "H", label: "Half day", color: CON.amber },
  { id: "A", label: "Absent", color: CON.red },
];

/** Morning attendance: one tap per worker. Works with no network (sent later). */
export default function ConAttendanceScreen({ navigation, route }: MainStackProps<"ConAttendance">) {
  const { projectId } = route.params;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const isAdmin = user?.userType === "CU";
  const [date, setDate] = useState(route.params.date ?? dayKey());
  const [data, setData] = useState<AttendanceDay | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [fromPhone, setFromPhone] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [adding, setAdding] = useState<{ name: string; trade: string; wage: string } | null>(null);
  const { cheer, cheerNode } = useCheer();

  useLayoutEffect(() => navigation.setOptions({ title: tx("Attendance") }), [navigation, tx]);

  const load = useCallback(async () => {
    const r = await getAttendance(projectId, date);
    setRefreshing(false);
    if (!r.ok || !r.data) {
      setMessage(tx(r.message));
      setData(null);
      setRows([]);
      return;
    }
    setData(r.data);
    setFromPhone(!!r.fromPhone);
    const waiting = await pendingAttendance(projectId, date);
    const extra = await pendingWorkers();
    const list: Row[] = r.data.items.map((w) => {
      const p = waiting[String(w.workerId)];
      return {
        key: String(w.workerId), workerId: w.workerId, name: w.name, trade: w.trade, dailyWage: w.dailyWage,
        status: ((p ? p.status : w.status) as AttStatus | null) ?? null, otHours: Number((p ? p.otHours : w.otHours) ?? 0),
      };
    });
    for (const w of extra) {
      const p = waiting[`ref:${w.clientRef}`];
      list.push({ key: `ref:${w.clientRef}`, workerId: 0, workerClientRef: w.clientRef, name: w.name, trade: w.trade, dailyWage: 0,
        status: (p?.status as AttStatus | null) ?? null, otHours: Number(p?.otHours ?? 0), local: true });
    }
    setRows(list);
    setDirty(false);
  }, [date, projectId, tx]);

  useEffect(() => {
    void load();
  }, [load]);

  const mark = (key: string, status: AttStatus | null) => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, status: r.status === status ? null : status, otHours: status === "A" ? 0 : r.otHours } : r)));
    setDirty(true);
  };
  const ot = (key: string, delta: number) => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, otHours: Math.max(0, Math.min(12, r.otHours + delta)) } : r)));
    setDirty(true);
  };
  /** Marks everyone not marked yet the same as the day before (most of the team comes every day). */
  const sameAsYesterday = async () => {
    const prev = new Date(`${date}T00:00:00`);
    prev.setDate(prev.getDate() - 1);
    const r = await getAttendance(projectId, dayKey(prev));
    if (!r.ok || !r.data) return setMessage(tx(r.message));
    const before = new Map(r.data.items.filter((i) => i.status).map((i) => [String(i.workerId), i]));
    if (before.size === 0) return setMessage(`🤷 ${tx("No attendance on the day before.")}`);
    let n = 0;
    setRows((rs) =>
      rs.map((x) => {
        const b = before.get(x.key);
        if (x.status || !b?.status) return x;
        n++;
        return { ...x, status: b.status as AttStatus, otHours: Number(b.otHours ?? 0) };
      })
    );
    setDirty(true);
    setTimeout(() => setMessage(`🔁 ${tx("Copied from the day before. Check and save.")}`), 0);
    return n;
  };

  const allPresent = () => {
    setRows((rs) => rs.map((r) => (r.status ? r : { ...r, status: "P" })));
    setDirty(true);
  };

  const totals = useMemo(() => {
    const t = { P: 0, H: 0, A: 0, wage: 0, unmarked: 0 };
    rows.forEach((r) => {
      if (!r.status) t.unmarked++;
      else t[r.status]++;
      if (r.status === "P") t.wage += r.dailyWage;
      if (r.status === "H") t.wage += r.dailyWage / 2;
    });
    return t;
  }, [rows]);

  const save = async () => {
    const entries = rows
      .filter((r) => r.status || r.workerId > 0)
      .map((r) => ({ workerId: r.workerId, workerClientRef: r.workerClientRef, status: r.status ?? "", otHours: r.otHours || undefined }));
    if (!entries.some((e) => e.status)) return setMessage(tx("Mark at least one worker."));
    setSaving(true);
    const label = `${tx("Attendance")} ${new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${totals.P + totals.H} ${tx("present")}`;
    const r = await saveCon("attendance", { projectId, workDate: date, entries }, label, projectId);
    setSaving(false);
    if (!r.ok) return setMessage(tx(r.message));
    setDirty(false);
    // Proof for the owner: where the phone was when today's attendance was saved (sent later when offline).
    if (date === dayKey()) {
      void currentSpot().then((spot) => {
        if (spot)
          void saveCon("attendanceProof", { clientRef: newRef(), projectId, workDate: date, ...spot }, `📍 ${tx("Attendance location")}`, projectId);
      });
    }
    const n = totals.P + totals.H;
    cheer(n >= 10 ? "💪" : "👷", tx("Attendance done!"),
      `${tx("{{n}} workers on site today", { n })}${r.queued ? ` · ⏳ ${tx("sends when there is network")}` : ""}`);
    if (!r.queued) void load();
  };

  const addWorker = async () => {
    if (!adding || adding.name.trim().length < 2) return setMessage(tx("Enter the worker's name."));
    const clientRef = newRef();
    const r = await saveCon("worker", { id: 0, clientRef, name: adding.name.trim(), trade: adding.trade || undefined, dailyWage: Number(adding.wage) || 0, otRate: 0 },
      `${tx("New worker")}: ${adding.name.trim()}`);
    setMessage(tx(r.message));
    if (!r.ok) return;
    setAdding(null);
    // Keep today's marks, then reload so the worker shows (from the server, or as waiting on this phone).
    const keep = rows;
    await load();
    setRows((rs) => rs.map((x) => keep.find((k) => k.key === x.key) ?? { ...x, status: "P" as AttStatus }));
    setDirty(true);
  };

  const shown = rows.filter((r) => !search || r.name.toLowerCase().includes(search.toLowerCase()) || (r.trade ?? "").toLowerCase().includes(search.toLowerCase()));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ConProjectNav projectId={projectId} current="ConAttendance" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <DayBar date={date} onChange={(d) => (dirty ? setMessage(tx("Save first, then change the day.")) : setDate(d))} />
        <SyncStrip onSent={dirty ? undefined : load} />
        <OfflineNote show={fromPhone} />

        {data === null && !message ? (
          <ActivityIndicator color={CON.accent} style={{ marginTop: 32 }} />
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 10 }}>
              {rows.length > 8 && <Searchbar placeholder={tx("Search")} value={search} onChangeText={setSearch} style={{ width: "100%", height: 44 }} inputStyle={{ minHeight: 44 }} />}
              <Button mode="outlined" icon="check-all" onPress={allPresent} textColor={CON.green}>{tx("All present")}</Button>
              <Button mode="outlined" icon="content-copy" onPress={() => void sameAsYesterday()} textColor={CON.sky} compact>{tx("Same as yesterday")}</Button>
            </View>

            <Card style={{ paddingVertical: 4 }}>
              {rows.length === 0 ? (
                <Empty icon="account-hard-hat" title={tx("No workers yet")} text={tx("Add the workers who come to this site.")} />
              ) : (
                shown.map((r) => (
                  <View key={r.key} style={[styles.row, { borderColor: c.border, flexWrap: "wrap" }]}>
                    <View style={{ flex: 1, minWidth: 120 }}>
                      <Text style={{ color: c.text, fontWeight: "700" }} numberOfLines={1}>{r.name}{r.local ? " ⏳" : ""}</Text>
                      {!!r.trade && <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx(r.trade)}</Text>}
                    </View>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {MARKS.map((m) => {
                        const on = r.status === m.id;
                        return (
                          <Pressable key={m.id} onPress={() => mark(r.key, m.id)} accessibilityRole="button" accessibilityState={{ selected: on }}
                            accessibilityLabel={`${r.name}: ${tx(m.label)}`}
                            style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: m.color, backgroundColor: on ? m.color : "transparent", alignItems: "center", justifyContent: "center" }}>
                            <Text style={{ color: on ? "#fff" : m.color, fontWeight: "900", fontSize: 16 }}>{m.id}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {(r.status === "P" || r.status === "H") && (
                      <View style={{ flexDirection: "row", alignItems: "center", width: "100%", justifyContent: "flex-end" }}>
                        <Text style={{ color: c.textMuted, fontSize: 12 }}>{tx("Overtime")}</Text>
                        <IconButton icon="minus" size={16} onPress={() => ot(r.key, -1)} disabled={r.otHours <= 0} accessibilityLabel={tx("Less overtime")} />
                        <Text style={{ color: c.text, fontWeight: "800", minWidth: 28, textAlign: "center" }}>{r.otHours}h</Text>
                        <IconButton icon="plus" size={16} onPress={() => ot(r.key, 1)} accessibilityLabel={tx("More overtime")} />
                      </View>
                    )}
                  </View>
                ))
              )}
            </Card>
            <Button icon="account-plus-outline" mode="text" textColor={CON.accent} onPress={() => setAdding({ name: "", trade: "", wage: "" })}>
              {tx("Add a worker")}
            </Button>

            {(data?.attendancePhoto || (data?.attendancePhotos ?? 0) > 0) && (
              <Card>
                <ConPhotos projectId={projectId} date={date} entity="Attendance" title="Attendance photo" onMessage={setMessage} />
                <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 6 }}>
                  {tx("Take one photo of the workers at the site. Tell them first that it is for the attendance record.")}
                </Text>
              </Card>
            )}

            {isAdmin && data?.proofs && data.proofs.length > 0 && (
              <Card>
                <Text style={{ color: c.text, fontWeight: "800", marginBottom: 6 }}>📍 {tx("Where attendance was saved")}</Text>
                {data.proofs.map((p) => (
                  <Text key={p.id} style={{ color: p.distanceM != null && p.distanceM > 500 ? CON.red : c.text, marginBottom: 2 }}>
                    {p.by} · {new Date(p.takenAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                    {p.distanceM != null
                      ? ` · ${p.distanceM <= 300 ? `✅ ${tx("at the site")}` : `${distanceText(p.distanceM)} ${tx("from the site")}`}`
                      : ` · ${tx("site location not set")}`}
                  </Text>
                ))}
                {!data.hasSiteLocation && (
                  <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 4 }}>
                    {tx("Set the site location on the project form (Edit project) while standing at the site.")}
                  </Text>
                )}
              </Card>
            )}
            {date === dayKey() && (
              <Text style={{ color: c.textMuted, fontSize: 12, textAlign: "center", marginTop: 4 }}>
                📍 {tx("When you save, this phone's location is noted once, so the owner can see attendance was marked at the site.")}
              </Text>
            )}
          </>
        )}
      </ScrollView>

      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.border }}>
        <Text style={{ color: c.text, textAlign: "center", marginBottom: 8, fontWeight: "700" }}>
          {tx("Present")} {totals.P} · {tx("Half day")} {totals.H} · {tx("Absent")} {totals.A}
          {totals.unmarked ? ` · ${tx("Not marked")} ${totals.unmarked}` : ""}
          {data?.items.some((i) => i.dailyWage > 0) ? ` · ${formatInr(totals.wage)}` : ""}
        </Text>
        <Button mode="contained" buttonColor={CON.accent} onPress={save} loading={saving} disabled={saving || !dirty} contentStyle={{ height: 50 }} style={{ borderRadius: 12 }}>
          {tx(dirty ? "Save attendance" : "Saved")}
        </Button>
      </View>

      <Sheet visible={!!adding} title={tx("Add a worker")} onClose={() => setAdding(null)}>
        {adding && (
          <View style={{ gap: 12 }}>
            <TextInput mode="outlined" label={tx("Name")} value={adding.name} onChangeText={(v) => setAdding({ ...adding, name: v })} autoFocus maxLength={100} />
            <View style={styles.wrap}>
              {["Mason", "Helper", "Carpenter", "Bar bender", "Electrician", "Plumber", "Painter"].map((t) => (
                <Chip key={t} selected={adding.trade === t} onPress={() => setAdding({ ...adding, trade: adding.trade === t ? "" : t })}>{tx(t)}</Chip>
              ))}
            </View>
            <TextInput mode="outlined" label={tx("Daily wage ₹ (optional)")} keyboardType="numeric" value={adding.wage}
              onChangeText={(v) => setAdding({ ...adding, wage: v.replace(/[^0-9.]/g, "") })} />
            <Button mode="contained" buttonColor={CON.accent} onPress={addWorker} style={{ borderRadius: 12 }}>{tx("Add")}</Button>
          </View>
        )}
      </Sheet>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")} style={{ marginBottom: 110 }}>{message}</Snackbar>
      {cheerNode}
    </View>
  );
}
