import React, { useCallback, useState } from "react";
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, TextInput } from "react-native-paper";
import { useFocusEffect, useRoute, type RouteProp } from "@react-navigation/native";
import { schoolError } from "../../../api/school";
import { staffReply, staffThread, staffThreads, type Message, type StaffThread } from "../../../api/schoolLife";
import { useSchoolAuth } from "../../../context/SchoolAuthContext";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { Notice } from "../../../components/ui/AuthUi";
import { pushSchoolScreen } from "../../../school/schoolMenu";
import { SCHOOL_GREEN, day, ui } from "../schoolUi";
import { ChatView } from "./lifeUi";

/** Staff: conversations with parents, newest first; unread ones marked. */
export default function StaffMessagesScreen() {
  const { school } = useSchoolAuth();
  const sid = school?.user.schoolId ?? "";
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [items, setItems] = useState<StaffThread[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setItems((await staffThreads(sid)).items);
      setError("");
    } catch (e) {
      setError(schoolError(e, "Could not load messages."));
    } finally {
      setLoading(false);
    }
  }, [sid]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  const t = q.trim().toLowerCase();
  return (
    <FlatList
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{ padding: 16 }}
      data={items.filter((x) => !t || x.studentName.toLowerCase().includes(t) || x.className.toLowerCase().includes(t))}
      keyExtractor={(x) => x.studentId}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}
      ListHeaderComponent={
        <View style={{ gap: 8, marginBottom: 8 }}>
          {error ? <Notice kind="error" text={error} /> : null}
          <TextInput mode="outlined" dense placeholder="Search name or class" value={q} onChangeText={setQ} left={<TextInput.Icon icon="magnify" />} activeOutlineColor={SCHOOL_GREEN} />
        </View>
      }
      ListEmptyComponent={<Text style={{ color: c.textMuted, textAlign: "center", marginTop: 24 }}>💬 No messages from parents yet.</Text>}
      renderItem={({ item: x }) => (
        <Pressable onPress={() => pushSchoolScreen("SchoolThread", { studentId: x.studentId, title: x.studentName })} style={[styles.row, { backgroundColor: c.surface, borderColor: x.unreadForStaff ? SCHOOL_GREEN : c.border }]}>
          <View style={styles.avatar}>
            <Text style={{ color: "#fff", fontWeight: "800" }}>{x.studentName.charAt(0)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontWeight: "700" }}>
              {x.studentName} <Text style={{ color: c.textMuted, fontWeight: "400", fontSize: 12 }}>{x.className} {x.section}</Text>
            </Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }} numberOfLines={1}>
              {x.last?.from === "staff" ? "You: " : ""}
              {x.last?.text}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end", gap: 4 }}>
            <Text style={{ color: c.textMuted, fontSize: 11 }}>{x.last ? day(x.last.at) : ""}</Text>
            {x.unreadForStaff ? <Text style={styles.badge}>{x.unreadForStaff}</Text> : null}
          </View>
        </Pressable>
      )}
    />
  );
}

/** Staff: one conversation with a child's parent. */
export function StaffThreadScreen() {
  const route = useRoute<RouteProp<{ SchoolThread: { studentId: string; title?: string } }, "SchoolThread">>();
  const studentId = route.params.studentId;
  const { school } = useSchoolAuth();
  const sid = school?.user.schoolId ?? "";
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [messages, setMessages] = useState<Message[]>([]);
  const [who, setWho] = useState<{ parentName: string; parentPhone: string; className: string; section: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      void staffThread(sid, studentId)
        .then((r) => {
          setMessages(r.messages);
          setWho(r.student);
        })
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, [sid, studentId]),
  );

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {who ? (
        <Pressable onPress={() => who.parentPhone && void Linking.openURL(`tel:${who.parentPhone}`)} style={[styles.who, { borderBottomColor: c.border, backgroundColor: c.surface }]}>
          <Text style={{ color: c.text }}>
            👪 {who.parentName} · {who.className} {who.section}
          </Text>
          {who.parentPhone ? <Text style={{ color: SCHOOL_GREEN, fontWeight: "700" }}>📞 {who.parentPhone}</Text> : null}
        </Pressable>
      ) : null}
      <ChatView
        messages={messages}
        mine="staff"
        onSend={async (text) => {
          try {
            const m = await staffReply(sid, studentId, text);
            setMessages((l) => [...l, m]);
          } catch (e) {
            throw new Error(schoolError(e, "Could not send."));
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 14, borderWidth: 1, marginBottom: 8 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: SCHOOL_GREEN, alignItems: "center", justifyContent: "center" },
  badge: { backgroundColor: "#f59e0b", color: "#1f1300", borderRadius: 999, paddingHorizontal: 7, fontWeight: "800", fontSize: 11, overflow: "hidden" },
  who: { flexDirection: "row", justifyContent: "space-between", padding: 10, borderBottomWidth: 1 },
});
