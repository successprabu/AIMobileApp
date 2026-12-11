import React, { useMemo, useState } from "react";
import { Alert, FlatList, Linking, Modal, Pressable, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Checkbox, IconButton, Searchbar, Text } from "react-native-paper";
import * as Contacts from "expo-contacts";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../hooks/useAppTheme";
import { useTx } from "../i18n/site";

export type PickedContact = { name: string; phone: string };

/** Indian mobile numbers as 10 digits; other numbers as given. */
export function cleanPhone(raw?: string | null): string {
  const s = String(raw ?? "").replace(/[^\d+]/g, "");
  const d = s.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) return d.slice(2);
  if (d.length === 11 && d.startsWith("0")) return d.slice(1);
  if (d.length === 10) return d;
  return s;
}

type Row = PickedContact & { key: string };

async function loadContacts(): Promise<Row[] | null> {
  const { status, canAskAgain } = await Contacts.requestPermissionsAsync();
  if (status !== "granted") {
    Alert.alert("Contacts", "Allow access to contacts to pick people from your phone.", [
      { text: "Cancel", style: "cancel" },
      ...(canAskAgain ? [] : [{ text: "Open settings", onPress: () => void Linking.openSettings() }]),
    ]);
    return null;
  }
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers], sort: Contacts.SortTypes.FirstName });
  const seen = new Set<string>();
  const rows: Row[] = [];
  for (const c of data) {
    const phone = cleanPhone(c.phoneNumbers?.find((p) => p.number)?.number);
    const name = (c.name ?? "").trim();
    if (!phone && !name) continue;
    const key = `${name}|${phone}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ key, name: name || phone, phone });
  }
  return rows;
}

/**
 * "From contacts" button: opens a searchable list of the phone's contacts.
 * Single mode returns one person on tap; multiple mode lets you tick several and add them.
 */
export function ContactPickButton({
  multiple = false,
  onPick,
  label,
  mode = "text",
}: {
  multiple?: boolean;
  onPick: (people: PickedContact[]) => void;
  label?: string;
  mode?: "text" | "outlined" | "contained";
}) {
  const tx = useTx();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [chosen, setChosen] = useState<Record<string, boolean>>({});

  const open = async () => {
    setLoading(true);
    try {
      const list = await loadContacts();
      if (list) setRows(list);
    } catch {
      Alert.alert("Contacts", "Could not read the contacts on this phone.");
    } finally {
      setLoading(false);
    }
  };
  const close = () => {
    setRows(null);
    setQ("");
    setChosen({});
  };

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => !s || `${r.name} ${r.phone}`.toLowerCase().includes(s));
  }, [rows, q]);
  const picked = (rows ?? []).filter((r) => chosen[r.key]);

  const tap = (r: Row) => {
    if (!multiple) {
      onPick([{ name: r.name, phone: r.phone }]);
      close();
    } else setChosen((x) => ({ ...x, [r.key]: !x[r.key] }));
  };

  return (
    <>
      <Button mode={mode} icon="account-box-outline" onPress={() => void open()} loading={loading} disabled={loading} compact={mode === "text"} style={{ alignSelf: "flex-start" }}>
        {label ?? tx("From contacts")}
      </Button>
      <Modal visible={!!rows} animationType="slide" onRequestClose={close}>
        <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top }}>
          <View style={styles.head}>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: "800", flex: 1 }}>{tx("Choose from contacts")}</Text>
            <IconButton icon="close" onPress={close} accessibilityLabel={tx("Cancel")} />
          </View>
          <Searchbar placeholder={tx("Search name or number")} value={q} onChangeText={setQ} style={{ marginHorizontal: 12, marginBottom: 8 }} autoFocus />
          {rows && rows.length === 0 ? (
            <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 24 }}>{tx("No contacts on this phone.")}</Text>
          ) : null}
          <FlatList
            data={shown}
            keyExtractor={(r) => r.key}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={30}
            ListEmptyComponent={rows === null ? <ActivityIndicator style={{ marginTop: 24 }} /> : null}
            renderItem={({ item }) => (
              <Pressable onPress={() => tap(item)} style={({ pressed }) => [styles.row, { borderBottomColor: c.border, backgroundColor: pressed ? `${c.primary}12` : "transparent" }]}>
                {multiple ? <Checkbox status={chosen[item.key] ? "checked" : "unchecked"} onPress={() => tap(item)} /> : null}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontWeight: "600" }}>{item.name}</Text>
                  {item.phone ? <Text style={{ color: c.textMuted, fontSize: 12 }}>{item.phone}</Text> : null}
                </View>
              </Pressable>
            )}
          />
          {multiple ? (
            <View style={[styles.foot, { paddingBottom: insets.bottom + 10, borderTopColor: c.border }]}>
              <Button
                mode="contained"
                disabled={!picked.length}
                onPress={() => {
                  onPick(picked.map(({ name, phone }) => ({ name, phone })));
                  close();
                }}
                contentStyle={{ height: 48 }}
              >
                {tx("Add {{n}}", { n: picked.length })}
              </Button>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", paddingLeft: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  foot: { padding: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
