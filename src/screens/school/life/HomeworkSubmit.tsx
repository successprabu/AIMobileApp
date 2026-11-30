import React, { useState } from "react";
import { View } from "react-native";
import { Text } from "react-native-paper";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { schoolError } from "../../../api/school";
import { submitHomework, type Submission } from "../../../api/schoolLife";
import { PillButton } from "../../../components/ui/AuthUi";
import { SCHOOL_GREEN, day } from "../schoolUi";

/** Parent: send a photo of finished homework (camera or gallery), then see "seen by teacher". */
export default function HomeworkSubmit({ schoolId, studentId, circularId, sub, onSent, color }: { schoolId: string; studentId: string; circularId: string; sub?: Submission; onSent: (s: Submission) => void; color: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const send = async (camera: boolean) => {
    setErr("");
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setErr("Please allow camera / photos access.");
    const r = camera ? await ImagePicker.launchCameraAsync({ quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, mediaTypes: ["images"] });
    if (r.canceled || !r.assets[0]) return;
    setBusy(true);
    try {
      const small = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 1400 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      const s = await submitHomework({ schoolId, studentId, circularId, data: `data:image/jpeg;base64,${small.base64}`, note: "" });
      onSent(s);
    } catch (e) {
      setErr(schoolError(e, "Could not send the photo."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ marginTop: 8 }}>
      {sub ? (
        <Text style={{ color: sub.seenAt ? "#15803d" : color, fontWeight: "700" }}>
          {sub.seenAt ? `✅ Seen by ${sub.seenBy}${sub.comment ? ` · “${sub.comment}”` : ""}` : `📷 Photo sent ${day(sub.submittedAt)} · waiting for the teacher`}
        </Text>
      ) : null}
      {!sub?.seenAt ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
          <PillButton label={sub ? "Send again" : "📷 Photo of finished work"} icon="camera" color={SCHOOL_GREEN} onPress={() => void send(true)} loading={busy} disabled={busy} style={{ flex: 1 }} />
          <PillButton label="Gallery" icon="image" color={SCHOOL_GREEN} onPress={() => void send(false)} disabled={busy} style={{ flex: 0.6 }} />
        </View>
      ) : null}
      {err ? <Text style={{ color: "#dc2626", marginTop: 4 }}>{err}</Text> : null}
    </View>
  );
}
