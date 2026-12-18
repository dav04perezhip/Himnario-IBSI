// Una vez al día: ¿hoy estás como músico o como cantante?
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { reconnectForRole } from "../lib/groups";
import { settingsStore, todayKey, updateSettings, useSettings } from "../lib/settings";
import { createStore, useStore } from "../lib/store";
import { useTheme } from "../lib/theme";

const manualStore = createStore(false);

export function openRolePicker() {
  manualStore.set(true);
}

export function chooseRole(role) {
  const before = settingsStore.get().role;
  updateSettings({ role, roleDay: todayKey() });
  manualStore.set(false);
  if (before !== role) reconnectForRole();
}

function Option({ role, value, icon, title, text }) {
  const theme = useTheme();
  return (
  <Pressable
    style={({ pressed }) => [
      styles.option,
      { backgroundColor: theme.surfaceSoft, borderColor: role === value ? theme.accent : "transparent" },
      pressed && { opacity: 0.7 }
    ]}
    onPress={() => chooseRole(value)}
  >
    <Text style={styles.icon}>{icon}</Text>
    <View style={{ flex: 1 }}>
      <Text style={[styles.optionTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.optionText, { color: theme.muted }]}>{text}</Text>
    </View>
  </Pressable>
);
}

export function RolePicker() {
  const theme = useTheme();
  const loaded = useSettings((s) => s.loaded);
  const roleDay = useSettings((s) => s.roleDay);
  const role = useSettings((s) => s.role);
  const manual = useStore(manualStore);
  const visible = loaded && (manual || roleDay !== todayKey());
  if (!visible) return null;


  return (
    <Modal transparent animationType="fade" visible>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <Text style={[styles.title, { color: theme.text }]}>¿Cómo vas a usar el himnario hoy?</Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>Lo puedes cambiar cuando quieras en Ajustes.</Text>
          <Option role={role} value="musico" icon="🎸" title="Músico" text="Letra con acordes, tonos, listados, grupos y seguir al director." />
          <Option role={role} value="cantante" icon="🎤" title="Cantante" text="Solo la letra. Haces tus listados y los envías a los músicos." />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "center", padding: 22 },
  card: { borderRadius: 22, padding: 20, gap: 12 },
  title: { fontSize: 21, fontWeight: "900" },
  subtitle: { fontSize: 14, marginTop: -6, marginBottom: 4 },
  option: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 16, borderWidth: 2 },
  icon: { fontSize: 34 },
  optionTitle: { fontSize: 18, fontWeight: "800" },
  optionText: { fontSize: 14, marginTop: 2, lineHeight: 19 }
});
