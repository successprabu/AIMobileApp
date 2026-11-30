import React, { useState } from "react";
import { View } from "react-native";
import { ActivityIndicator } from "react-native-paper";
import { parentAsk, schoolError } from "../../../api/school";
import type { Message } from "../../../api/schoolLife";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { SCHOOL_GREEN, ui } from "../schoolUi";
import { ChatView, useMyChildren } from "./lifeUi";

const QUICK = ["How is the attendance?", "Any fee due?", "How were the last exam marks?", "வருகை எப்படி உள்ளது?"];

/** Parent: ask the school AI about one child (attendance, fees, marks) in English or Tamil. */
export default function ParentAskScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { child, picker, loading } = useMyChildren();
  const [byChild, setByChild] = useState<Record<string, Message[]>>({});

  if (loading) {
    return (
      <View style={[ui.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={SCHOOL_GREEN} />
      </View>
    );
  }
  const id = child?.student.id ?? "";
  const add = (m: Message) => setByChild((x) => ({ ...x, [id]: [...(x[id] ?? []), m] }));
  const msg = (from: "parent" | "staff", text: string): Message => ({ id: `${Date.now()}-${Math.random()}`, studentId: id, from, byName: from === "staff" ? "🤖 School AI" : "You", text, at: new Date().toISOString() });

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {picker ? <View style={{ paddingHorizontal: 14, paddingTop: 8 }}>{picker}</View> : null}
      <ChatView
        messages={byChild[id] ?? []}
        mine="parent"
        quick={QUICK}
        busyText="🤖 Thinking…"
        note={`🤖 Ask about ${child?.student.name.split(" ")[0] ?? "your child"}'s attendance, fees or marks — in English or Tamil.`}
        onSend={async (text) => {
          if (!child) return;
          if (text.length < 3) throw new Error("Please type a longer question.");
          add(msg("parent", text));
          try {
            add(msg("staff", await parentAsk(id, text)));
          } catch (e) {
            add(msg("staff", schoolError(e, "Could not answer now. Please try again.")));
          }
        }}
      />
    </View>
  );
}
