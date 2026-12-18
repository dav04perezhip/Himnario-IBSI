// Piezas pequeñas que usan varias pantallas.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../lib/theme";

export function Button({ label, onPress, kind = "primary", disabled, style }) {
  const t = useTheme();
  const colors = {
    primary: { bg: t.primary, fg: t.onPrimary },
    soft: { bg: t.surfaceSoft, fg: t.primaryText },
    danger: { bg: "rgba(212,60,60,0.14)", fg: "#d43c3c" },
    live: { bg: t.live, fg: "#fff" }
  }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.button, { backgroundColor: colors.bg }, (pressed || disabled) && { opacity: 0.55 }, style]}
    >
      <Text style={[styles.buttonText, { color: colors.fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, onPress, onLongPress, style }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      style={({ pressed }) => [styles.card, { backgroundColor: t.surface, borderColor: t.border }, pressed && { opacity: 0.7 }, style]}
    >
      {children}
    </Pressable>
  );
}

export function Empty({ icon, title, text, children }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      {icon ? <Text style={styles.emptyIcon}>{icon}</Text> : null}
      <Text style={[styles.emptyTitle, { color: t.text }]}>{title}</Text>
      {text ? <Text style={[styles.emptyText, { color: t.muted }]}>{text}</Text> : null}
      {children}
    </View>
  );
}

export function SectionTitle({ children }) {
  const t = useTheme();
  return <Text style={[styles.section, { color: t.muted }]}>{children}</Text>;
}

export function MenuButton({ onPress, color = "#fff" }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityLabel="Más opciones" style={{ paddingHorizontal: 6 }}>
      <Text style={{ color, fontSize: 24, fontWeight: "900", marginTop: -8 }}>⋯</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  buttonText: { fontSize: 16, fontWeight: "800" },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 10 },
  empty: { alignItems: "center", paddingHorizontal: 30, paddingTop: 50, gap: 8 },
  emptyIcon: { fontSize: 44 },
  emptyTitle: { fontSize: 18, fontWeight: "800", textAlign: "center" },
  emptyText: { fontSize: 15, textAlign: "center", lineHeight: 21 },
  section: { fontSize: 13, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", marginTop: 22, marginBottom: 2 }
});
