import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, HelperText, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useAppTheme } from "../../hooks/useAppTheme";
import { STATUS_COLOR, SUPPORT_TYPES, fmtWhen, type SupportForm, type SupportOption, type SupportRequest } from "../../api/support";

type SendResult = { ok: boolean; message: string };

/** The support request form, shared by DigiMoi / Mahal / Construction (Help & support) and School. */
export function SupportFormCard({
  types = SUPPORT_TYPES,
  defaultPhone,
  onSend,
  sentNote,
}: {
  types?: SupportOption[];
  defaultPhone: string;
  onSend: (f: SupportForm) => Promise<SendResult>;
  /** Shown after sending, under "Request sent". */
  sentNote: string;
}) {
  const { t } = useTranslation();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [typeId, setTypeId] = useState(0);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState(defaultPhone);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState("");
  const [failed, setFailed] = useState("");

  const send = async () => {
    const er: Record<string, string> = {};
    if (!typeId) er.type = t("supportTypeRequired", { defaultValue: "Please choose what it is about." });
    if (title.trim().length < 5) er.title = t("supportTitleShort", { defaultValue: "Please write a short subject (at least 5 letters)." });
    if (description.trim().length < 10) er.description = t("supportDescShort", { defaultValue: "Please describe the problem in a few words." });
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) er.phone = t("supportPhoneInvalid", { defaultValue: "Please enter a valid phone number." });
    setErrors(er);
    if (Object.keys(er).length) return;
    setSending(true);
    setFailed("");
    const r = await onSend({ typeId, title: title.trim(), description: description.trim(), contactNumber: phone.trim() });
    setSending(false);
    if (r.ok) {
      setSent(r.message || t("supportSent", { defaultValue: "Request sent. Our team will contact you soon." }));
      setTypeId(0);
      setTitle("");
      setDescription("");
    } else setFailed(r.message);
  };

  if (sent)
    return (
      <View style={{ alignItems: "center", paddingVertical: 10 }}>
        <MaterialCommunityIcons name="check-circle" size={52} color={c.success} />
        <Text style={{ color: c.text, fontWeight: "800", fontSize: 16, marginTop: 6, textAlign: "center" }}>{sent}</Text>
        <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 2 }}>{sentNote}</Text>
        <Button onPress={() => setSent("")} style={{ marginTop: 8 }}>
          {t("supportSendAnother", { defaultValue: "Send another request" })}
        </Button>
      </View>
    );

  return (
    <>
      <Text style={{ color: c.textMuted, marginBottom: 8 }}>{t("supportType", { defaultValue: "What is it about?" })} *</Text>
      <View style={styles.pills} accessibilityRole="radiogroup">
        {types.map((o) => {
          const on = o.id === typeId;
          return (
            <Pressable
              key={o.id}
              onPress={() => {
                setTypeId(o.id);
                setErrors((e) => ({ ...e, type: "" }));
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.pill, { backgroundColor: on ? c.primary : "transparent", borderColor: on ? c.primary : errors.type ? c.danger : c.border }]}
            >
              <Text style={{ color: on ? "#fff" : c.text, fontSize: 13, fontWeight: on ? "800" : "600" }}>{t(`supportType${o.id}`, { defaultValue: o.name })}</Text>
            </Pressable>
          );
        })}
      </View>
      {errors.type ? <HelperText type="error">{errors.type}</HelperText> : null}
      <TextInput mode="outlined" label={`${t("supportSubject", { defaultValue: "Subject" })} *`} value={title} onChangeText={setTitle} maxLength={150} error={!!errors.title} style={{ marginTop: 12 }} />
      <HelperText type={errors.title ? "error" : "info"}>{errors.title || t("supportSubjectHint", { defaultValue: "For example: Receipt not printing" })}</HelperText>
      <TextInput
        mode="outlined"
        label={`${t("supportDescription", { defaultValue: "Describe the problem" })} *`}
        value={description}
        onChangeText={setDescription}
        multiline
        numberOfLines={4}
        maxLength={4000}
        error={!!errors.description}
        style={{ minHeight: 110 }}
      />
      <HelperText type={errors.description ? "error" : "info"}>
        {errors.description || t("supportDescriptionHint", { defaultValue: "What did you do, what happened, and which screen it was on." })}
      </HelperText>
      <TextInput mode="outlined" label={`${t("supportContact", { defaultValue: "Phone number to call you on" })} *`} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={16} error={!!errors.phone} />
      {errors.phone ? <HelperText type="error">{errors.phone}</HelperText> : <View style={{ height: 10 }} />}
      {failed ? <Text style={{ color: c.danger, marginBottom: 8 }}>{failed}</Text> : null}
      <Button mode="contained" icon="send" onPress={send} loading={sending} disabled={sending} style={{ borderRadius: 12 }} contentStyle={{ height: 48 }}>
        {t("sendRequest", { defaultValue: "Send request" })}
      </Button>
    </>
  );
}

/** One of the user's requests, with the team's reply and a close button. */
export function SupportRequestCard({ item, onClose, closing }: { item: SupportRequest; onClose: () => void; closing: boolean }) {
  const { t } = useTranslation();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tone = STATUS_COLOR[item.statusId] ?? c.textMuted;
  return (
    <View style={[styles.req, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontWeight: "800" }}>{item.title}</Text>
          <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 2 }}>
            #{item.id} · {t(`supportType${item.typeId}`, { defaultValue: item.type })} · {fmtWhen(item.createdDt)}
          </Text>
        </View>
        <View style={[styles.chip, { backgroundColor: `${tone}1f`, borderColor: `${tone}55` }]}>
          <Text style={{ color: tone, fontSize: 12, fontWeight: "800" }}>{t(`supportStatus${item.statusId}`, { defaultValue: item.status })}</Text>
        </View>
      </View>
      {item.description ? (
        <Text style={{ color: c.textMuted, marginTop: 8 }} numberOfLines={4}>
          {item.description}
        </Text>
      ) : null}
      {item.reply ? (
        <View style={[styles.reply, { borderLeftColor: c.primary, backgroundColor: `${c.primary}12` }]}>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>
            {t("supportTeamReply", { defaultValue: "Reply from MySuccess support" })}
            {item.updatedDt ? ` · ${fmtWhen(item.updatedDt)}` : ""}
          </Text>
          <Text style={{ color: c.text, marginTop: 4 }}>{item.reply}</Text>
        </View>
      ) : null}
      {item.statusId !== 4 ? (
        <Button compact icon="check-circle-outline" onPress={onClose} loading={closing} disabled={closing} style={{ alignSelf: "flex-start", marginTop: 6 }}>
          {item.statusId === 3 ? t("supportSolvedClose", { defaultValue: "Solved, close it" }) : t("supportCloseRequest", { defaultValue: "Close request" })}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  req: { borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 10 },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  reply: { marginTop: 10, padding: 10, borderRadius: 10, borderLeftWidth: 3 },
});
