import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  Button,
  Card,
  Divider,
  SegmentedButtons,
  Snackbar,
  Switch,
  Text,
  TextInput,
} from "react-native-paper";
import { DEFAULT_SLIP, printSlip, readSlipSettings, saveSlipSettings, type SlipEntry, type SlipSettings } from "../utils/receiptSlip";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { authPost } from "../api/client";
import { DuplicateCard, OfflineStrip, SidePicker, useFunctionInfo, useSide } from "../components/moitech/FunctionDay";
import { isOffline, newClientRef, queueMoi } from "../utils/moiQueue";
import { useTx } from "../i18n/site";
import type { DuplicateEntry } from "../types/transaction";
import { useVoiceInput } from "../hooks/useVoiceInput";
import { PATHS } from "../api/endpoints";
import NewReceiptHeaderRight from "../components/NewReceiptHeaderRight";
import VoiceEntryButton from "../components/VoiceEntryButton";
import type { VoiceEntry } from "../api/moitech";
import VoiceTextField from "../components/VoiceTextField";
import { useFormAutoSave } from "../hooks/useFormAutoSave";
import { useVoiceSaveSpeech } from "../hooks/useVoiceSaveSpeech";
import { useAuth } from "../context/AuthContext";
import {
  useSessionFunctionId,
  useSyncFormFunctionId,
} from "../hooks/useSessionFunctionId";
import { useLanguage } from "../context/LanguageContext";
import { SUGGESTION_LANG_LABEL } from "../constants/suggestionLanguages";
import type { MainStackParamList } from "../navigation/types";
import type { AuthUser } from "../types/auth";
import type {
  LastRecordResponse,
  TransactionFormData,
  TransactionSaveResponse,
} from "../types/transaction";
import {
  hasValidationErrors,
  isTransactionValid,
  validateTransaction,
} from "../utils/transactionValidation";
import { useAppTheme } from "../hooks/useAppTheme";
/* Import / template — re-enable later:
import TransactionImportModal from "../components/TransactionImportModal";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";
import { importTemplateCsv } from "../utils/transactionImport";
*/
import { useThemedInputProps } from "../hooks/useThemedInputProps";
import { sectionIcon, sectionTitleStyle } from "../components/ui/SectionIcon";

function dateUTC() {
  return new Date(new Date().toUTCString()).toISOString();
}

function emptyForm(customerId: number, functionId: number, userId: string): TransactionFormData {
  return {
    id: 0,
    customerId,
    villageName: "",
    initial: "",
    name: "",
    oldAmount: 0,
    newAmount: 0,
    amount: 0,
    remarks: "",
    phoneNo: "",
    createdBy: userId,
    createdDt: dateUTC(),
    updatedBy: userId,
    updatedDt: dateUTC(),
    isActive: true,
    type: "R",
    returnStatus: "N",
    returnRemark: "",
    functionId,
    // Given now, so the server saves this receipt once even if it is sent again (offline, or a retry).
    clientRef: newClientRef(),
  };
}

// Counter mode: one tap for the usual moi amounts.
const QUICK_AMOUNTS = [101, 201, 501, 1001, 2001, 5001];

export default function NewReceiptScreen() {
  const { t } = useTranslation();
  const { suggestionTargetLanguage } = useLanguage();
  const { user } = useAuth();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const inputTheme = useThemedInputProps();
  const styles = useMemo(() => makeReceiptStyles(c), [c]);
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();

  const u = user as AuthUser;
  const customerId = (u.customerID as number) ?? 0;
  const functionId = useSessionFunctionId();
  const userId = String(u.id ?? "SYSTEM");

  const [formData, setFormData] = useState<TransactionFormData>(() =>
    emptyForm(customerId, functionId, userId)
  );
  useSyncFormFunctionId(setFormData);
  const tx = useTx();
  const fnInfo = useFunctionInfo(customerId, functionId);
  const { sides, side, setSide } = useSide(fnInfo);
  const [sideError, setSideError] = useState(false);
  const [dup, setDup] = useState<DuplicateEntry | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof TransactionFormData, string>>>({});
  const [saving, setSaving] = useState(false);
  const [autoTranslateEnabled, setAutoTranslateEnabled] = useState(false);
  const [lastRecord, setLastRecord] = useState<LastRecordResponse["data"] | null>(null);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [showTotals, setShowTotals] = useState(false);
  // Counter mode: only village, name and amount, quick amount buttons, big Save. Kept on this phone.
  const [counter, setCounterState] = useState(false);
  useEffect(() => {
    void AsyncStorage.getItem("digimoi-counter").then((v) => setCounterState(v === "1"));
  }, []);
  const setCounter = (on: boolean) => {
    setCounterState(on);
    void AsyncStorage.setItem("digimoi-counter", on ? "1" : "0");
  };
  // Receipt slip printer (kept on this phone).
  const [slip, setSlipState] = useState<SlipSettings>(DEFAULT_SLIP);
  useEffect(() => {
    void readSlipSettings().then(setSlipState);
  }, []);
  const setSlip = (patch: Partial<SlipSettings>) =>
    setSlipState((s) => {
      const next = { ...s, ...patch };
      void saveSlipSettings(next);
      return next;
    });
  const printEntry = useCallback(
    async (entry: SlipEntry, settings: SlipSettings) => {
      const err = await printSlip(entry, fnInfo, settings, {
        title: tx("Moi receipt"),
        old: tx("Old"),
        new: tx("New"),
        total: tx("Total"),
        paid: tx("Paid by"),
        cash: tx("Cash"),
        online: tx("Online"),
        thanks: tx("Thank you for your blessings"),
      });
      if (err) setSnack({ visible: true, message: err, isError: true, duration: 4000 });
    },
    [fnInfo, tx]
  );
  const [snack, setSnack] = useState({
    visible: false,
    message: "",
    isError: false,
    duration: 4000,
  });

  const handleSpeechResultBase = useCallback((field: string, transcript: string) => {
    if (field === "phoneNo") {
      setFormData((prev) => ({
        ...prev,
        phoneNo: transcript.replace(/\D/g, "").slice(0, 15),
      }));
      return;
    }
    if (field === "oldAmount" || field === "newAmount") {
      const numeric = transcript.replace(/[^\d.]/g, "");
      setFormData((prev) => ({
        ...prev,
        [field]: numeric ? Number(numeric) : 0,
      }));
      return;
    }
    setFormData((prev) => ({ ...prev, [field]: transcript }));
  }, []);

  const resetFingerprintRef = React.useRef<(() => void) | null>(null);
  const submitRef = React.useRef<
    (source: "manual" | "auto" | "voice") => Promise<boolean>
  >(async () => false);

  const isValid = useMemo(
    () => Boolean(functionId) && isTransactionValid(formData, t),
    [formData, functionId, t]
  );

  const flashSnack = useCallback((message: string) => {
    setSnack({
      visible: true,
      message,
      isError: false,
      duration: 6000,
    });
  }, []);

  const flashAutoSaveHint = useCallback(() => {
    flashSnack(t("autoSaveHint"));
  }, [flashSnack, t]);

  const flashTranslateHint = useCallback(() => {
    flashSnack(
      t("translateHint", {
        language: SUGGESTION_LANG_LABEL[suggestionTargetLanguage],
      })
    );
  }, [flashSnack, t, suggestionTargetLanguage]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: t("addTransaction"),
      headerRight: () => (
        <NewReceiptHeaderRight
          translateEnabled={autoTranslateEnabled}
          onTranslateChange={setAutoTranslateEnabled}
          onTranslateEnabled={flashTranslateHint}
          onAutoSaveEnabled={flashAutoSaveHint}
        />
      ),
    });
  }, [navigation, t, flashAutoSaveHint, flashTranslateHint, autoTranslateEnabled]);

  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      amount: Number(prev.oldAmount) + Number(prev.newAmount),
    }));
  }, [formData.oldAmount, formData.newAmount]);

  const showMessage = (message: string, isError = false, duration = 4000) => {
    setSnack({ visible: true, message, isError, duration });
  };

  // Voice-only entry: the whole receipt said in one go fills the form (nothing is saved until Save).
  const fillFromVoice = useCallback((v: VoiceEntry) => {
    setFormData((prev) => ({
      ...prev,
      villageName: v.villageName || prev.villageName,
      initial: v.initial || prev.initial,
      name: v.name || prev.name,
      newAmount: v.amount ?? prev.newAmount,
      oldAmount: v.oldAmount ?? prev.oldAmount,
      phoneNo: v.phoneNo || prev.phoneNo,
    }));
  }, []);
  const voiceMessage = useCallback((message: string, isError = false) => setSnack({ visible: true, message, isError, duration: 5000 }), []);

  const updateField = <K extends keyof TransactionFormData>(
    key: K,
    value: TransactionFormData[K]
  ) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleVoice = async (field: string) => {
    const ok = await toggleRecording(field);
    if (ok === "unsupported") {
      showMessage(t("speechRequiresExpoGo"), true);
      return;
    }
    if (ok === false) showMessage(t("speechNotAvailable"), true);
  };

  const handleClear = () => {
    setFormData(emptyForm(customerId, functionId, userId));
    setErrors({});
  };

  const handleSubmit = useCallback(
    async (source: "manual" | "auto" | "voice" = "manual", force = false): Promise<boolean> => {
      if (saving || (dup && !force)) return false;

      if (!functionId) {
        if (source !== "auto") showMessage(t("pleaseCreateFunction"), true);
        return false;
      }

      const validationErrors = validateTransaction(formData, t);
      if (hasValidationErrors(validationErrors)) {
        if (source !== "auto") setErrors(validationErrors);
        return false;
      }

      if (sides.length && !side) {
        if (source !== "auto") setSideError(true);
        return false;
      }

      const payload: TransactionFormData = { ...formData, side: side || null, checkDuplicate: !force };
      const ready = () => {
        setFormData(emptyForm(customerId, functionId, userId));
        setErrors({});
        resetFingerprintRef.current?.();
      };
      setSaving(true);
      try {
        const res = await authPost<TransactionSaveResponse>(
          PATHS.SAVE_TRANSACTION,
          payload as unknown as Record<string, unknown>
        );

        if (res.data?.duplicate) {
          // Same name, village and amount already in this function: ask before saving it twice.
          setDup(res.data.duplicate);
          return false;
        }
        if (res.result) {
          if (res.data) setLastRecord(res.data);
          if (slip.auto) void printEntry({ ...payload, ...(res.data?.transaction ?? {}) } as SlipEntry, slip);
          setFormData(emptyForm(customerId, functionId, userId));
          setErrors({});
          resetFingerprintRef.current?.();
          showMessage(
            source === "auto" ? t("autoSaved") : t("transactionSaved")
          );
          return true;
        }
        if (source !== "auto") {
          showMessage(res.message ?? t("an_error_occurred"), true);
        }
        return false;
      } catch (e: unknown) {
        if (isOffline(e)) {
          // No network: keep it on the phone and send it when the connection is back.
          await queueMoi(payload);
          const offlineEntry = {
            clientRef: payload.clientRef,
            villageName: payload.villageName,
            initial: payload.initial,
            name: payload.name,
            oldAmount: Number(payload.oldAmount) || 0,
            newAmount: Number(payload.newAmount) || 0,
            amount: Number(payload.amount) || 0,
          };
          setLastRecord({ transaction: offlineEntry });
          if (slip.auto) void printEntry(offlineEntry, slip);
          ready();
          showMessage(tx("No internet. Saved on this device; it will be sent automatically."));
          return true;
        }
        const msg =
          e && typeof e === "object" && "response" in e
            ? (e as { response?: { data?: { message?: string } } }).response?.data
                ?.message
            : undefined;
        if (source !== "auto") showMessage(msg ?? t("an_error_occurred"), true);
        return false;
      } finally {
        setSaving(false);
      }
    },
    [saving, functionId, formData, t, customerId, userId, sides, side, dup, tx, slip, printEntry]
  );

  submitRef.current = handleSubmit;

  const { resetSaveFingerprint, triggerAutoSave } = useFormAutoSave({
    formData,
    isValid,
    saving,
    onSave: (source) => submitRef.current(source),
    mode: "blur",
  });
  resetFingerprintRef.current = resetSaveFingerprint;

  const handleSpeechResult = useVoiceSaveSpeech(handleSpeechResultBase, () => {
    void submitRef.current("voice");
  });
  const { recordingField, toggleRecording } = useVoiceInput(handleSpeechResult);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <OfflineStrip />
        {lastRecord?.transaction ? (
          <Card style={styles.card}>
            <Card.Title
              left={sectionIcon("history", "#0ea5e9")}
              titleStyle={sectionTitleStyle}
              title={t("lastRecordHistory")}
              right={(props) => (
                <Button
                  {...props}
                  compact
                  onPress={() => setHistoryExpanded(!historyExpanded)}
                >
                  {historyExpanded ? "−" : "+"}
                </Button>
              )}
            />
            {historyExpanded ? (
              <Card.Content>
                <Text>
                  {t("placeName")}: {lastRecord.transaction.villageName}
                </Text>
                <Text>
                  {t("name")}: {lastRecord.transaction.name}
                </Text>
                <Text>
                  {t("amount")}: {lastRecord.transaction.amount}
                </Text>
                <View style={styles.totalRow}>
                  <Text>{t("totalRecord")}:</Text>
                  <Button compact onPress={() => setShowTotals(!showTotals)}>
                    {showTotals ? t("hide") : t("show")}
                  </Button>
                  <Text>{showTotals ? lastRecord.totalTrans : "•••••"}</Text>
                </View>
                <Text>
                  {t("totalAmount")}: {showTotals ? lastRecord.totalAmount : "•••••"}
                </Text>
                <Button compact icon="printer" onPress={() => void printEntry(lastRecord.transaction as SlipEntry, slip)} style={{ alignSelf: "flex-start", marginTop: 6 }}>
                  {tx("Print slip")}
                </Button>
              </Card.Content>
            ) : null}
          </Card>
        ) : null}

        <VoiceEntryButton onFill={fillFromVoice} onMessage={voiceMessage} />

        <Card style={styles.card}>
          <Card.Content>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "800", color: c.text }}>{tx("Counter mode")}</Text>
              <Switch value={counter} onValueChange={setCounter} color={c.primary} accessibilityLabel={tx("Counter mode")} />
            </View>
            <Text variant="labelLarge" style={styles.label}>
              {t("village")} *
            </Text>
            <VoiceTextField
              value={formData.villageName}
              onChangeText={(v) => updateField("villageName", v)}
              fieldName="villageName"
              placeholder={t("enter_village")}
              suggestionsEnabled={autoTranslateEnabled}
              enableSuggestions
              errorText={errors.villageName}
              recordingField={recordingField}
              onToggleVoice={handleVoice}
            />

            <Text variant="labelLarge" style={styles.label}>
              {t("name")} *
            </Text>
            <VoiceTextField
              value={formData.name}
              onChangeText={(v) => updateField("name", v)}
              fieldName="name"
              placeholder={t("enter_name")}
              suggestionsEnabled={autoTranslateEnabled}
              enableSuggestions
              errorText={errors.name}
              recordingField={recordingField}
              onToggleVoice={handleVoice}
            />

            <Text variant="labelLarge" style={styles.label}>
              {t("initial")}
            </Text>
            <VoiceTextField
              value={formData.initial}
              onChangeText={(v) => updateField("initial", v)}
              fieldName="initial"
              placeholder={t("enter_initial")}
              suggestionsEnabled={autoTranslateEnabled}
              enableSuggestions
              recordingField={recordingField}
              onToggleVoice={handleVoice}
            />

            <View style={styles.row2}>
              {!counter && (
              <View style={styles.half}>
                <Text variant="labelLarge" style={styles.label}>
                  {t("oldAmount")} *
                </Text>
                <TextInput
                  {...inputTheme}
                  mode="outlined"
                  keyboardType="numeric"
                  value={String(formData.oldAmount || "")}
                  onChangeText={(v) =>
                    updateField("oldAmount", v === "" ? 0 : Number(v))
                  }
                  error={!!errors.oldAmount}
                  right={
                    <TextInput.Icon
                      icon={recordingField === "oldAmount" ? "microphone-off" : "microphone"}
                      onPress={() => handleVoice("oldAmount")}
                    />
                  }
                  style={[inputTheme.style, styles.amountInput]}
                />
                {errors.oldAmount ? (
                  <Text variant="bodySmall" style={styles.error}>
                    {errors.oldAmount}
                  </Text>
                ) : null}
              </View>
              )}
              <View style={styles.half}>
                <Text variant="labelLarge" style={styles.label}>
                  {counter ? t("amount", { defaultValue: "Amount" }) : t("newAmount")} *
                </Text>
                <TextInput
                  {...inputTheme}
                  mode="outlined"
                  keyboardType="numeric"
                  value={String(formData.newAmount || "")}
                  onChangeText={(v) =>
                    updateField("newAmount", v === "" ? 0 : Number(v))
                  }
                  onBlur={() => triggerAutoSave()}
                  error={!!errors.newAmount}
                  right={
                    <TextInput.Icon
                      icon={recordingField === "newAmount" ? "microphone-off" : "microphone"}
                      onPress={() => handleVoice("newAmount")}
                    />
                  }
                  style={[inputTheme.style, styles.amountInput]}
                />
                {errors.newAmount ? (
                  <Text variant="bodySmall" style={styles.error}>
                    {errors.newAmount}
                  </Text>
                ) : null}
              </View>
            </View>

            {counter ? (
              <View style={styles.quick} accessibilityLabel={tx("Quick amounts")}>
                {QUICK_AMOUNTS.map((a) => (
                  <Button
                    key={a}
                    compact
                    mode={Number(formData.newAmount) === a ? "contained" : "outlined"}
                    onPress={() => updateField("newAmount", a)}
                    labelStyle={{ fontSize: 17, fontWeight: "800" }}
                    style={styles.quickBtn}
                  >
                    ₹{a.toLocaleString("en-IN")}
                  </Button>
                ))}
              </View>
            ) : (
              <>
                <Text variant="labelLarge" style={styles.label}>
                  {t("total")} *
                </Text>
                <TextInput
                  {...inputTheme}
                  mode="outlined"
                  value={String(formData.amount)}
                  disabled
                  style={[inputTheme.style, styles.amountInput]}
                />
              </>
            )}

            <SidePicker sides={sides} value={side} error={sideError} onChange={(s) => { setSide(s); setSideError(false); }} />

            <Divider style={styles.divider} />

            {dup && (
              <DuplicateCard
                dup={dup}
                onCancel={() => {
                  setDup(null);
                  handleClear();
                }}
                onSaveAnyway={() => {
                  setDup(null);
                  void handleSubmit("manual", true);
                }}
              />
            )}

            <View style={styles.actions}>
              <Button
                mode="contained"
                icon="content-save"
                onPress={() => void handleSubmit("manual")}
                loading={saving}
                disabled={saving}
                style={styles.actionBtn}
                contentStyle={counter ? { height: 60 } : undefined}
                labelStyle={counter ? { fontSize: 20 } : undefined}
              >
                {saving ? t("processing_your_request") : t("save")}
              </Button>
              <Button
                mode="outlined"
                icon="close"
                onPress={handleClear}
                disabled={saving}
                style={styles.actionBtn}
              >
                {t("clearButton")}
              </Button>
            </View>

            {!counter && (
            <>
            <Text variant="titleSmall" style={[styles.optionalHeading, { color: c.textMuted }]}>
              {t("mobile_optional_section", { defaultValue: "Optional" })}
            </Text>

            <Text variant="labelLarge" style={styles.label}>
              {t("mobile")}
            </Text>
            <TextInput
              {...inputTheme}
              mode="outlined"
              keyboardType="phone-pad"
              value={formData.phoneNo}
              onChangeText={(v) => updateField("phoneNo", v.replace(/\D/g, ""))}
              placeholder={t("enter_mobile")}
              error={!!errors.phoneNo}
              right={
                <TextInput.Icon
                  icon={recordingField === "phoneNo" ? "microphone-off" : "microphone"}
                  onPress={() => handleVoice("phoneNo")}
                />
              }
              style={[inputTheme.style, styles.amountInput]}
            />
            {errors.phoneNo ? (
              <Text variant="bodySmall" style={styles.error}>
                {errors.phoneNo}
              </Text>
            ) : null}

            <Text variant="labelLarge" style={styles.label}>
              {t("remarks")}
            </Text>
            <VoiceTextField
              value={formData.remarks}
              onChangeText={(v) => updateField("remarks", v)}
              fieldName="remarks"
              placeholder={t("enter_remarks")}
              suggestionsEnabled={autoTranslateEnabled}
              enableSuggestions
              recordingField={recordingField}
              onToggleVoice={handleVoice}
            />
            </>
            )}
          </Card.Content>
        </Card>

        <Card style={styles.card}>
          <Card.Content>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "700", color: c.text }}>{tx("Print a slip after each save")}</Text>
                <Text variant="bodySmall" style={{ color: c.textMuted }}>
                  {tx("For a Bluetooth receipt printer: choose it once in the print window (RawBT or the printer's app).")}
                </Text>
              </View>
              <Switch value={slip.auto} onValueChange={(v) => setSlip({ auto: v })} color={c.primary} accessibilityLabel={tx("Print a slip after each save")} />
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
              <SegmentedButtons
                style={{ flex: 1 }}
                value={String(slip.width)}
                onValueChange={(v) => setSlip({ width: v === "80" ? 80 : 58 })}
                buttons={[
                  { value: "58", label: "58 mm" },
                  { value: "80", label: "80 mm" },
                ]}
              />
              <Button compact onPress={() => void printEntry({ clientRef: "TEST01", initial: "K", name: "Kumar", villageName: "Madurai", oldAmount: 500, newAmount: 501, amount: 1001, payMode: "Cash" }, slip)}>
                {tx("Test print")}
              </Button>
            </View>
          </Card.Content>
        </Card>
      </ScrollView>

      <Snackbar
        visible={snack.visible}
        onDismiss={() => setSnack((s) => ({ ...s, visible: false }))}
        duration={snack.duration}
        style={snack.isError ? styles.snackError : undefined}
      >
        {snack.message}
      </Snackbar>
    </KeyboardAvoidingView>
  );
}

function makeReceiptStyles(c: ReturnType<typeof useAppTheme>["theme"]["colors"]) {
  return StyleSheet.create({
    flex: { flex: 1, backgroundColor: c.background },
    scroll: { padding: 12, paddingBottom: 32 },
    optionalHeading: { marginTop: 20, marginBottom: 4, fontWeight: "600" },
    card: { marginBottom: 12, backgroundColor: c.card },
    label: { marginTop: 8, marginBottom: 4, color: c.textMuted },
    row2: { flexDirection: "row", gap: 8 },
    half: { flex: 1 },
    amountInput: { marginBottom: 4 },
    error: { color: c.danger, marginBottom: 4 },
    divider: { marginVertical: 16 },
    actions: { flexDirection: "row", gap: 12, justifyContent: "center" },
    actionBtn: { flex: 1 },
    totalRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 8,
    },
    snackError: { backgroundColor: c.danger },
    quick: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
    quickBtn: { minWidth: 96 },
  });
}
