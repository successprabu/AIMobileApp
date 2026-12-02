import React, { useCallback, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Button, Chip, FAB, Snackbar, Switch, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { getProjects, listConStaff, saveConStaff, type ConProject, type ConStaff } from "../../api/construction";
import Sheet from "../../components/ui/Sheet";
import { CON, Card, Empty, styles } from "../../components/construction/ConUi";

type Form = { id: number; name: string; phone: string; password: string; role: string; projectIds: number[]; isActive: boolean };

const CAN = ["Mark attendance", "Write the daily report", "Record materials", "Add tasks and report issues", "Add workers"];
const CANNOT = ["See wages, rates and budgets", "Approve reports", "Add projects or staff", "Correct attendance older than 7 days"];

/** Admin: logins for site supervisors and engineers, and the sites each one works on. */
export default function ConStaffScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const [list, setList] = useState<ConStaff[] | null>(null);
  const [projects, setProjects] = useState<ConProject[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: tx("Site staff") }), [navigation, tx]);

  const load = useCallback(async () => {
    const [s, p] = await Promise.all([listConStaff(), getProjects()]);
    setRefreshing(false);
    setList(s.ok ? s.data ?? [] : []);
    if (!s.ok) setMessage(tx(s.message));
    setProjects((p.data?.projects ?? []).filter((x) => x.isActive));
  }, [tx]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const save = async () => {
    if (!form) return;
    setSaving(true);
    const r = await saveConStaff(form);
    setSaving(false);
    setMessage(tx(r.message));
    if (r.ok) {
      setForm(null);
      void load();
    }
  };

  const toggleProject = (id: number) =>
    form && setForm({ ...form, projectIds: form.projectIds.includes(id) ? form.projectIds.filter((x) => x !== id) : [...form.projectIds, id] });

  const editing = !!form?.id;
  const projectName = (id: number) => projects.find((p) => p.id === id)?.name;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <Text style={{ color: c.textMuted, marginBottom: 12 }}>{tx("Give each supervisor their own login. They see only the sites you put them on.")}</Text>
        <Card>
          {list === null ? (
            <ActivityIndicator color={CON.accent} />
          ) : list.length === 0 ? (
            <Empty icon="account-hard-hat" title={tx("No site staff yet")} text={tx("Add a supervisor so they can record the day from their own phone.")} />
          ) : (
            list.map((s) => (
              <Pressable key={s.id} onPress={() => setForm({ ...s, password: "" })} accessibilityRole="button" accessibilityLabel={`${tx("Edit")} ${s.name}`}
                style={[styles.row, { borderColor: c.border, opacity: s.isActive ? 1 : 0.55 }]}>
                <MaterialCommunityIcons name="account-hard-hat" size={28} color={CON.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontWeight: "700" }}>{s.name} · {tx(s.role)}</Text>
                  <Text style={{ color: c.textMuted, fontSize: 12 }}>{s.phone}</Text>
                  <Text style={{ color: c.textMuted, fontSize: 12 }} numberOfLines={2}>
                    {s.projectIds.map(projectName).filter(Boolean).join(", ") || tx("No site yet")}
                  </Text>
                </View>
                <MaterialCommunityIcons name="pencil-outline" size={20} color={c.textMuted} />
              </Pressable>
            ))
          )}
        </Card>
        <Card>
          <Text style={{ color: c.text, fontWeight: "800", marginBottom: 6 }}>{tx("Site staff can")}</Text>
          {CAN.map((t) => <Rule key={t} ok text={tx(t)} />)}
          <Text style={{ color: c.text, fontWeight: "800", marginVertical: 6 }}>{tx("Only you can")}</Text>
          {CANNOT.map((t) => <Rule key={t} text={tx(t)} />)}
        </Card>
      </ScrollView>

      <FAB icon="plus" label={tx("Add site staff")} color="#fff" style={{ position: "absolute", right: 16, bottom: 24, backgroundColor: CON.accent }}
        onPress={() => setForm({ id: 0, name: "", phone: "", password: "", role: "Supervisor", projectIds: [], isActive: true })} />

      <Sheet visible={!!form} title={tx(editing ? "Edit site staff" : "Add site staff")} onClose={() => !saving && setForm(null)}>
        {form && (
          <View style={{ gap: 12 }}>
            <TextInput mode="outlined" label={tx("Name")} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} autoFocus={!editing} />
            <TextInput mode="outlined" label={tx("Mobile number")} keyboardType="phone-pad" value={form.phone}
              onChangeText={(v) => setForm({ ...form, phone: v.replace(/\D/g, "").slice(0, 10) })} />
            <TextInput mode="outlined" label={tx(editing ? "New password (leave empty to keep)" : "Password")} value={form.password}
              secureTextEntry={!show} autoComplete="new-password" onChangeText={(v) => setForm({ ...form, password: v })}
              right={<TextInput.Icon icon={show ? "eye-off" : "eye"} onPress={() => setShow((x) => !x)} accessibilityLabel={tx("Show password")} />} />
            <View style={styles.wrap}>
              {["Supervisor", "Engineer"].map((r) => <Chip key={r} selected={form.role === r} onPress={() => setForm({ ...form, role: r })}>{tx(r)}</Chip>)}
            </View>
            <Text style={{ color: c.textMuted }}>{tx("Sites")}</Text>
            <View style={styles.wrap}>
              {projects.length === 0 ? <Text style={{ color: c.textMuted }}>{tx("Add a project first.")}</Text> : projects.map((p) => (
                <Chip key={p.id} icon="crane" selected={form.projectIds.includes(p.id)} onPress={() => toggleProject(p.id)}>{p.name}</Chip>
              ))}
            </View>
            {editing && (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: c.text }}>{tx(form.isActive ? "Can sign in" : "Blocked from signing in")}</Text>
                <Switch value={form.isActive} onValueChange={(v) => setForm({ ...form, isActive: v })} />
              </View>
            )}
            <Button mode="contained" buttonColor={CON.accent} onPress={save} loading={saving} disabled={saving} style={{ borderRadius: 12 }}>{tx("Save")}</Button>
          </View>
        )}
      </Sheet>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}

function Rule({ text, ok = false }: { text: string; ok?: boolean }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 3 }}>
      <MaterialCommunityIcons name={ok ? "check" : "close"} size={18} color={ok ? c.success : c.danger} />
      <Text style={{ color: c.text, flex: 1 }}>{text}</Text>
    </View>
  );
}
