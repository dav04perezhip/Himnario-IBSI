import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../lib/theme";

// Fila de una alabanza: número, título, una línea debajo (letra que coincide o artista) y el tono.
export function HymnRow({ hymn, subtitle, keyLabel, onPress, onLongPress, right, dim }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: t.surface, borderColor: t.border },
        pressed && styles.pressed,
        dim && styles.dim
      ]}
    >
      <Text style={[styles.number, { color: hymn.mine ? t.accent : t.primaryText }]}>{hymn.mine ? "★" : hymn.number}</Text>
      <View style={styles.text}>
        <Text style={[styles.title, { color: t.text }]} numberOfLines={2}>{hymn.title}</Text>
        {subtitle ? <Text style={[styles.sub, { color: t.muted }]} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {keyLabel ? (
        <Text style={[styles.key, { color: t.chord, backgroundColor: t.surfaceSoft }]}>{keyLabel}</Text>
      ) : null}
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginTop: 8
  },
  pressed: { opacity: 0.6 },
  dim: { opacity: 0.5 },
  number: { width: 44, fontSize: 17, fontWeight: "800" },
  text: { flex: 1 },
  title: { fontSize: 16, fontWeight: "600" },
  sub: { fontSize: 13, marginTop: 3 },
  key: {
    marginLeft: 8,
    minWidth: 38,
    textAlign: "center",
    fontWeight: "700",
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 6,
    overflow: "hidden"
  }
});
