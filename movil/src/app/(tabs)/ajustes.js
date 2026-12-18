// Ajustes: modo del día, pantalla, señales, nombre y actualizar las alabanzas.
import { ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import Constants from "expo-constants";
import { refreshShared, useCatalog } from "../../lib/catalog";
import { setFontScale, updateSettings, useSettings } from "../../lib/settings";
import { showToast } from "../../lib/toast";
import { useTheme } from "../../lib/theme";
import { Button, Card, SectionTitle } from "../../components/ui";
import { openRolePicker } from "../../components/RolePicker";
import { showSheet } from "../../components/Sheet";

function Row({ title, text, value, onChange }) {
  const t = useTheme();
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: t.text }]}>{title}</Text>
        {text ? <Text style={[styles.rowText, { color: t.muted }]}>{text}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: t.primaryText }} />
    </View>
  );
}

export default function SettingsScreen() {
  const t = useTheme();
  const { hymns } = useCatalog();
  const role = useSettings((s) => s.role);
  const keepAwake = useSettings((s) => s.keepAwake);
  const vibrate = useSettings((s) => s.vibrate);
  const myName = useSettings((s) => s.myName);
  const fontScale = useSettings((s) => s.fontScale);

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
      <SectionTitle>Modo</SectionTitle>
      <Card>
        <Text style={[styles.rowTitle, { color: t.text }]}>
          {role === "cantante" ? "🎤 Cantante" : "🎸 Músico"}
        </Text>
        <Text style={[styles.rowText, { color: t.muted }]}>
          {role === "cantante"
            ? "Ves solo la letra. Haces tus listados y los envías a los músicos."
            : "Ves la letra con acordes, cambias tonos y sigues al director."}
        </Text>
        <Button label="Cambiar de modo" kind="soft" style={{ marginTop: 12 }} onPress={openRolePicker} />
      </Card>

      <SectionTitle>Pantalla</SectionTitle>
      <Card>
        <Row
          title="Mantener la pantalla encendida"
          text="Mientras tienes una alabanza abierta, el teléfono no se apaga solo."
          value={keepAwake}
          onChange={(value) => updateSettings({ keepAwake: value })}
        />
        <View style={[styles.sep, { backgroundColor: t.border }]} />
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: t.text }]}>Tamaño de la letra</Text>
            <Text style={[styles.rowText, { color: t.muted }]}>{Math.round(fontScale * 100)}% · o pellizca la letra con dos dedos</Text>
          </View>
          <Button label="A−" kind="soft" onPress={() => setFontScale(fontScale - 0.1)} style={styles.small} />
          <Button label="A+" kind="soft" onPress={() => setFontScale(fontScale + 0.1)} style={styles.small} />
        </View>
      </Card>

      <SectionTitle>En vivo</SectionTitle>
      <Card>
        <Row
          title="Vibrar con las señales del director"
          text="“Coro”, “Última vez”, “Final”…"
          value={vibrate}
          onChange={(value) => updateSettings({ vibrate: value })}
        />
      </Card>

      <SectionTitle>Grupos</SectionTitle>
      <Card>
        <Text style={[styles.rowTitle, { color: t.text }]}>Tu nombre: {myName || "—"}</Text>
        <Text style={[styles.rowText, { color: t.muted }]}>Es el que se usa al crear o unirte a un grupo nuevo.</Text>
        <Button
          label="Cambiar mi nombre"
          kind="soft"
          style={{ marginTop: 12 }}
          onPress={() => showSheet({
            title: "Tu nombre",
            inputs: [{ key: "name", value: myName, maxLength: 40, autoCapitalize: "words" }],
            onConfirm: ({ name }) => updateSettings({ myName: name.trim() })
          })}
        />
      </Card>

      <SectionTitle>Alabanzas</SectionTitle>
      <Card>
        <Text style={[styles.rowTitle, { color: t.text }]}>{hymns.length} alabanzas en el teléfono</Text>
        <Text style={[styles.rowText, { color: t.muted }]}>
          Las del himnario funcionan sin internet. Las que publican los administradores se bajan solas al abrir la app.
          Publicar o corregir alabanzas se sigue haciendo desde la página web.
        </Text>
        <Button
          label="Buscar alabanzas nuevas"
          kind="soft"
          style={{ marginTop: 12 }}
          onPress={async () => showToast((await refreshShared()) ? "Alabanzas al día." : "No se pudo conectar. Revisa tu internet.")}
        />
      </Card>

      <Text style={[styles.version, { color: t.muted }]}>Himnario IBSI · app {Constants.expoConfig?.version || "1.0.0"}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 120 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowTitle: { fontSize: 16, fontWeight: "800" },
  rowText: { fontSize: 14, marginTop: 4, lineHeight: 19 },
  sep: { height: StyleSheet.hairlineWidth, marginVertical: 14 },
  small: { paddingVertical: 8, paddingHorizontal: 12 },
  version: { textAlign: "center", marginTop: 26, fontSize: 13 }
});
