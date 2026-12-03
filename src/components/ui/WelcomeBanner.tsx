import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { product, type ProductId } from "../../constants/products";
import ProductArtwork from "./ProductArtwork";
import { greeting } from "../../screens/school/schoolUi";

/**
 * Dashboard greeting with product artwork and an optional row of actions.
 */
export default function WelcomeBanner({
  label,
  name,
  role,
  productId,
  style,
  children,
}: {
  label: string;
  name: string;
  role?: string;
  productId: ProductId;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const { hero } = product(productId);
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  return (
    <View style={[styles.card, { backgroundColor: hero.deep }, style]}>
      <View style={[styles.blob, { width: 200, height: 200, borderRadius: 100, top: -110, left: -60, backgroundColor: "rgba(255,255,255,0.12)" }]} />
      <View style={[styles.blob, { width: 160, height: 160, borderRadius: 80, bottom: -90, right: -30, backgroundColor: "rgba(0,0,0,0.14)" }]} />
      <View style={styles.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.label}>{greeting()} · {label}</Text>
          <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>
            {name || "—"}
          </Text>
          {role ? (
            <View style={styles.role}>
              <MaterialCommunityIcons name="shield-account-outline" size={13} color="#fff" />
              <Text style={styles.roleText} numberOfLines={1}>{role}</Text>
            </View>
          ) : null}
          <Text style={styles.date}>📅 {today}</Text>
        </View>
        <ProductArtwork productId={productId} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    padding: 18,
    marginBottom: 18,
    overflow: "hidden",
    shadowColor: "#7a0a3a",
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  blob: { position: "absolute" },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  label: { color: "rgba(255,255,255,0.85)", fontSize: 12, fontWeight: "700" },
  name: { color: "#fff", fontSize: 24, fontWeight: "900", marginTop: 2 },
  role: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, marginTop: 8 },
  roleText: { flexShrink: 1, color: "#fff", fontSize: 12, fontWeight: "700" },
  date: { color: "rgba(255,255,255,0.85)", fontSize: 12, fontWeight: "600", marginTop: 8 },
});
