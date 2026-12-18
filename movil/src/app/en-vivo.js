// El músico siguiendo al director: se abre sola la alabanza que el director tiene abierta,
// con su tono. Se puede ir adelante y atrás en el listado del director a su ritmo.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { Viewer } from "../components/Viewer";
import { hymnByNumber, useCatalog } from "../lib/catalog";
import { liveViewerList, setFollowerKey, useLive } from "../lib/groups";
import { getTranspose, useSettings } from "../lib/settings";
import { useTheme } from "../lib/theme";

export default function LiveScreen() {
  const theme = useTheme();
  useCatalog();
  const session = useLive();
  const singer = useSettings((s) => s.role === "cantante");
  const following = session?.role === "follower" ? session : null;
  // Al terminar el director se queda la última sesión para seguir a tu ritmo.
  const [last, setLast] = useState(following);
  if (following && following !== last) setLast(following);
  const active = following || last;
  const list = liveViewerList(active);
  const [current, setCurrent] = useState(active?.state?.hymn || null);

  // Cada vez que el director cambia de alabanza, se va a esa.
  const directorKey = following?.state?.hymn ? `${following.state.seq}|${following.state.hymn}` : null;
  const [seenKey, setSeenKey] = useState(directorKey);
  if (directorKey && directorKey !== seenKey) {
    setSeenKey(directorKey);
    setCurrent(following.state.hymn);
  }

  const hymn = current ? hymnByNumber(current) : null;
  if (!hymn) {
    return (
      <View style={[styles.empty, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: "En vivo" }} />
        <Text style={[styles.emptyText, { color: theme.muted }]}>
          {following ? "Esperando a que el director abra una alabanza…" : "No hay nadie dirigiendo ahora."}
        </Text>
      </View>
    );
  }

  const keys = list?.keys || {};
  const shift = Number.isInteger(keys[current]) ? keys[current] : getTranspose(current);
  const index = list ? list.hymns.indexOf(current) : -1;
  const directorHymn = following?.state?.hymn;
  const nav = list && index >= 0
    ? {
        name: list.name,
        index,
        total: list.hymns.length,
        prev: list.hymns[index - 1],
        next: list.hymns[index + 1],
        onGo: setCurrent
      }
    : null;

  return (
    <>
      <Stack.Screen options={{ title: following ? `🔴 ${following.groupName}` : "En vivo (terminó)" }} />
      {following && directorHymn && directorHymn !== current ? (
        <Pressable style={styles.back} onPress={() => setCurrent(directorHymn)}>
          <Text style={styles.backText}>Volver a donde va el director</Text>
        </Pressable>
      ) : null}
      {!following ? (
        <View style={[styles.ended, { backgroundColor: theme.surfaceSoft }]}>
          <Text style={{ color: theme.text, fontSize: 14 }}>El director terminó. Sigue a tu ritmo.</Text>
        </View>
      ) : null}
      <Viewer
        hymn={hymn}
        shift={singer ? 0 : shift}
        onShift={(next) => setFollowerKey(current, next)}
        nav={nav}
        note={list?.notes?.[current] || ""}
        singer={singer}
        follower={Boolean(following)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", paddingTop: 80, paddingHorizontal: 30 },
  emptyText: { fontSize: 16, textAlign: "center" },
  back: { backgroundColor: "#d43c3c", paddingVertical: 10, alignItems: "center" },
  backText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  ended: { paddingVertical: 10, alignItems: "center" }
});
