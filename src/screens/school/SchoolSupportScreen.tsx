import React from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useSchoolAuth } from "../../context/SchoolAuthContext";
import { CONTACT } from "../../api/admin";
import { sendSchoolSupport } from "../../api/support";
import { SupportFormCard } from "../support/SupportParts";

/**
 * MySuccess support for school admins and staff (problems with the School app or website).
 * School logins are on the school server, so the request goes to the MySuccess Enquiries inbox.
 */
export default function SchoolSupportScreen() {
  const { t } = useTranslation();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { school } = useSchoolAuth();
  const name = school?.user.name ?? "School user";
  const schoolLabel = school?.schoolName ?? school?.user.schoolId ?? "School";

  const waText = encodeURIComponent(`Hi, I need help with the School app (${schoolLabel}).`);
  const actions: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; color: string; url: string }[] = [
    { icon: "whatsapp", label: "WhatsApp", color: "#16a34a", url: `https://wa.me/${CONTACT.whatsapp}?text=${waText}` },
    { icon: "phone", label: t("callUs", { defaultValue: "Call us" }), color: "#0ea5e9", url: `tel:${CONTACT.phoneTel}` },
    { icon: "email-outline", label: "Email", color: "#8b5cf6", url: `mailto:support@mysuccessai.in?subject=${encodeURIComponent(`[School app] ${schoolLabel}`)}` },
  ];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.hero, { backgroundColor: "#16a34a" }]}>
          <MaterialCommunityIcons name="lifebuoy" size={34} color="#fff" />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{t("helpSupport", { defaultValue: "Help & support" })}</Text>
            <Text style={styles.heroSub}>{CONTACT.hours}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable key={a.label} onPress={() => Linking.openURL(a.url)} accessibilityRole="button" accessibilityLabel={a.label} style={({ pressed }) => [styles.action, { backgroundColor: c.card, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
              <MaterialCommunityIcons name={a.icon} size={24} color={a.color} />
              <Text style={{ color: c.text, fontWeight: "800", marginTop: 6 }}>{a.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.h, { color: c.text }]}>{t("newSupportRequest", { defaultValue: "New support request" })}</Text>
        <View style={[styles.card, { backgroundColor: c.card }]}>
          <SupportFormCard
            defaultPhone=""
            sentNote={t("supportSchoolSentNote", { defaultValue: "Our team will call or WhatsApp you on this number." })}
            onSend={(f) => sendSchoolSupport({ ...f, name, school: schoolLabel })}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 14, padding: 18, borderRadius: 20 },
  heroTitle: { color: "#fff", fontSize: 20, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.85)", fontSize: 13 },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  action: { flex: 1, alignItems: "center", padding: 12, borderRadius: 16, elevation: 1 },
  h: { fontWeight: "800", fontSize: 16, marginTop: 22, marginBottom: 10 },
  card: { borderRadius: 16, padding: 16, elevation: 1 },
});
