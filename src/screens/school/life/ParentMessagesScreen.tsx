import React, { useCallback, useState } from "react";
import { View } from "react-native";
import { ActivityIndicator } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import { schoolError } from "../../../api/school";
import { parentMarkRead, parentSend, parentThreads, type Message } from "../../../api/schoolLife";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { SCHOOL_GREEN, ui } from "../schoolUi";
import { ChatView, useMyChildren } from "./lifeUi";

/** Parent: messages with the school about one child. */
export default function ParentMessagesScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { child, picker, loading } = useMyChildren();
  const [byChild, setByChild] = useState<Record<string, Message[]>>({});
  const [busy, setBusy] = useState(true);

  useFocusEffect(
    useCallback(() => {
      void parentThreads()
        .then((l) => {
          setByChild(Object.fromEntries(l.map((t) => [t.studentId, t.messages])));
          for (const t of l) if (t.unreadForParent) void parentMarkRead(t.schoolId, t.studentId).catch(() => undefined);
        })
        .catch(() => undefined)
        .finally(() => setBusy(false));
    }, []),
  );

  if (loading || busy) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  const id = child?.student.id ?? "";
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {picker ? <View style={{ paddingHorizontal: 14, paddingTop: 8 }}>{picker}</View> : null}
      <ChatView
        messages={byChild[id] ?? []}
        mine="parent"
        note="Messages go to the school office and teachers. For anything urgent, please call the school."
        onSend={async (text) => {
          if (!child) return;
          try {
            const m = await parentSend({ schoolId: child.school.id, studentId: id, text });
            setByChild((x) => ({ ...x, [id]: [...(x[id] ?? []), m] }));
          } catch (e) {
            throw new Error(schoolError(e, "Could not send."));
          }
        }}
      />
    </View>
  );
}
