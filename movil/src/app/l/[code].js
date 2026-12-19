// Enlace de un listado compartido (https://…/l/CODIGO): se baja el listado y se guarda en este teléfono.
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SHARED_API } from "../../lib/catalog";
import { importSharedList } from "../../lib/lists";
import { useTheme } from "../../lib/theme";
import { Button } from "../../components/ui";

export default function SharedListLink() {
  const t = useTheme();
  const { code } = useLocalSearchParams();
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const clean = String(code || "").toUpperCase();
    fetch(`${SHARED_API}/lists/${encodeURIComponent(clean)}`)
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.list) throw new Error(data.error || "Ese listado ya no existe.");
        router.replace(`/listado/${importSharedList(data.list)}`);
      })
      .catch((err) => setError(err?.message === "Network request failed" ? "No se pudo conectar. Revisa tu internet." : err?.message || "No se pudo abrir el listado."));
  }, [code]);

  return (
    <View style={[styles.box, { backgroundColor: t.background }]}>
      <Stack.Screen options={{ title: "Listado compartido" }} />
      {error ? (
        <>
          <Text style={[styles.text, { color: t.text }]}>{error}</Text>
          <Button label="Ir al himnario" style={{ marginTop: 16 }} onPress={() => router.replace("/")} />
        </>
      ) : (
        <>
          <ActivityIndicator color={t.accent} />
          <Text style={[styles.text, { color: t.muted }]}>Abriendo el listado…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  text: { fontSize: 16, marginTop: 12, textAlign: "center" }
});
