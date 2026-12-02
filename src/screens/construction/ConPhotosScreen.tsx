import React, { useLayoutEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { Snackbar, Text } from "react-native-paper";
import type { MainStackProps } from "../../navigation/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useTx } from "../../i18n/site";
import { dayKey } from "../../api/construction";
import ConPhotos from "../../components/construction/ConPhotos";
import { Card, DayBar, SectionTitle, SyncStrip } from "../../components/construction/ConUi";
import ConProjectNav from "../../components/construction/ConProjectNav";

/** 📸 Site photos day by day: progress, work done, deliveries, problems. */
export default function ConPhotosScreen({ navigation, route }: MainStackProps<"ConPhotos">) {
  const { projectId } = route.params;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const [date, setDate] = useState(route.params.date ?? dayKey());
  const [message, setMessage] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: `📸 ${tx("Site photos")}` }), [navigation, tx]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ConProjectNav projectId={projectId} current="ConPhotos" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
        <DayBar date={date} onChange={setDate} />
        <SyncStrip />
        <Card>
          <SectionTitle icon="camera-outline" text={tx("Photos of the day")} />
          <ConPhotos key={date} projectId={projectId} date={date} entity="Site" title="Site photo" onMessage={setMessage} />
        </Card>
        <Text style={{ color: c.textMuted, textAlign: "center" }}>
          💡 {tx("Tip: take a photo from the same spot every day to see the building grow.")}
        </Text>
      </ScrollView>
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
