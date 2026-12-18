// Ventanita que sube desde abajo: opciones para elegir o campos para escribir.
//   showSheet({ title, message, options: [{ label, onPress, destructive }] })
//   showSheet({ title, inputs: [{ key, label, value, placeholder }], confirmLabel, onConfirm(values) })
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createStore, useStore } from "../lib/store";
import { useTheme } from "../lib/theme";

const sheetStore = createStore(null);

export function showSheet(config) {
  sheetStore.set({ ...config, id: Date.now() });
}

export function closeSheet() {
  sheetStore.set(null);
}

export function confirmSheet({ title, message, confirmLabel, destructive = true, onConfirm }) {
  showSheet({ title, message, options: [{ label: confirmLabel, destructive, onPress: onConfirm }] });
}

export function SheetHost() {
  const sheet = useStore(sheetStore);
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(null);
  if (sheet && sheet !== shown) {
    setShown(sheet);
    setValues(Object.fromEntries((sheet.inputs || []).map((input) => [input.key, input.value || ""])));
    setBusy(false);
    setError("");
  }

  if (!sheet) return null;

  // Cerrar sin confirmar (fondo, Cancelar o el botón Atrás).
  const cancel = () => {
    sheet.onCancel?.();
    closeSheet();
  };

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await sheet.onConfirm?.(values);
      if (result !== false) closeSheet();
    } catch (err) {
      setError(err?.message || "No se pudo completar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal transparent animationType="slide" visible onRequestClose={cancel}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={cancel} accessibilityLabel="Cerrar" />
        <View style={[styles.card, { paddingBottom: 16 + insets.bottom }]}>
          <View style={styles.handle} />
          {sheet.title ? <Text style={styles.title}>{sheet.title}</Text> : null}
          {sheet.message ? <Text style={styles.message}>{sheet.message}</Text> : null}
          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            {(sheet.inputs || []).map((input, index) => (
              <View key={input.key} style={styles.field}>
                {input.label ? <Text style={styles.label}>{input.label}</Text> : null}
                <TextInput
                  style={[styles.input, input.big && styles.inputBig]}
                  value={values[input.key] ?? ""}
                  onChangeText={(text) => setValues((v) => ({ ...v, [input.key]: input.transform ? input.transform(text) : text }))}
                  placeholder={input.placeholder}
                  placeholderTextColor={theme.muted}
                  maxLength={input.maxLength || 80}
                  autoCapitalize={input.autoCapitalize || "sentences"}
                  autoCorrect={false}
                  autoFocus={index === 0 && !input.value}
                  multiline={Boolean(input.multiline)}
                  secureTextEntry={Boolean(input.secure)}
                  returnKeyType={index === sheet.inputs.length - 1 ? "done" : "next"}
                  onSubmitEditing={index === sheet.inputs.length - 1 && !input.multiline ? confirm : undefined}
                />
              </View>
            ))}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {sheet.inputs?.length ? (
              <Pressable style={[styles.primary, busy && styles.disabled]} onPress={confirm} disabled={busy}>
                <Text style={styles.primaryText}>{busy ? "Un momento…" : sheet.confirmLabel || "Guardar"}</Text>
              </Pressable>
            ) : null}
            {(sheet.options || []).filter(Boolean).map((option) => (
              <Pressable
                key={option.label}
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                onPress={() => {
                  closeSheet();
                  option.onPress?.();
                }}
              >
                <Text style={[styles.optionText, option.destructive && styles.destructive]}>{option.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Pressable style={styles.cancel} onPress={cancel}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function makeStyles(t) {
  return StyleSheet.create({
    backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
    card: {
      backgroundColor: t.surface,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      paddingHorizontal: 18,
      paddingTop: 10,
      maxHeight: "85%"
    },
    handle: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: t.border, marginBottom: 12 },
    title: { fontSize: 18, fontWeight: "800", color: t.text, marginBottom: 6 },
    message: { fontSize: 14, color: t.muted, marginBottom: 10, lineHeight: 20 },
    scroll: { flexGrow: 0 },
    field: { marginBottom: 12 },
    label: { fontSize: 13, fontWeight: "700", color: t.muted, marginBottom: 6 },
    input: {
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 11,
      fontSize: 16,
      color: t.text,
      backgroundColor: t.background
    },
    inputBig: { fontSize: 26, fontWeight: "800", letterSpacing: 6, textAlign: "center" },
    error: { color: "#c0392b", marginBottom: 10, fontSize: 14 },
    primary: { backgroundColor: t.primary, borderRadius: 14, paddingVertical: 14, alignItems: "center", marginTop: 4 },
    primaryText: { color: t.onPrimary, fontSize: 16, fontWeight: "800" },
    disabled: { opacity: 0.5 },
    option: { paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border },
    pressed: { opacity: 0.5 },
    optionText: { fontSize: 17, color: t.text },
    destructive: { color: "#d43c3c", fontWeight: "700" },
    cancel: { paddingVertical: 14, alignItems: "center", marginTop: 6 },
    cancelText: { fontSize: 16, color: t.muted, fontWeight: "700" }
  });
}
