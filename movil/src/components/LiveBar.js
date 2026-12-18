// Barra flotante mientras hay alguien dirigiendo: para el director (Terminar) y para el músico
// (ir a lo que muestra el director, o dejar de seguir). También abre sola la pantalla "En vivo".
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { stopLive, useLive } from "../lib/groups";

export function LiveBar() {
  const session = useLive();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const lastSeq = useRef(null);
  const lastHymn = useRef(null);

  // El músico: cada vez que el director abre otra alabanza, se le abre a él también.
  useEffect(() => {
    if (session?.role !== "follower" || !session.state?.hymn) return;
    const seq = `${session.group}:${session.state.seq}`;
    if (lastSeq.current === seq) return;
    const hymnChanged = lastSeq.current === null || session.state.hymn !== lastHymn.current;
    lastSeq.current = seq;
    lastHymn.current = session.state.hymn;
    if (hymnChanged && pathname !== "/en-vivo") router.push("/en-vivo");
    // Solo cuando el director manda un estado nuevo, no al cambiar de pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.role, session?.state?.seq]);

  if (!session) return null;
  const director = session.role === "director";
  const offline = session.status !== "online";
  const text = offline
    ? `Reconectando… ${session.groupName}`
    : director
      ? `Dirigiendo · ${session.listeners} conectado${session.listeners === 1 ? "" : "s"}`
      : `${session.groupName} · ${session.state?.title || "esperando al director"}`;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 74 }]}>
      <View style={[styles.bar, offline && styles.offline]}>
        <Pressable
          style={styles.main}
          onPress={() => {
            if (!director && pathname !== "/en-vivo") router.push("/en-vivo");
          }}
        >
          <View style={styles.dot} />
          <Text style={styles.text} numberOfLines={1}>{text}</Text>
        </Pressable>
        <Pressable style={styles.stop} onPress={() => stopLive()} hitSlop={6}>
          <Text style={styles.stopText}>{director ? "Terminar" : "Salir"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 12, right: 12, alignItems: "center" },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#b52f2f",
    borderRadius: 999,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    maxWidth: 520,
    width: "100%",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6
  },
  offline: { backgroundColor: "#6b6b6b" },
  main: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#fff" },
  text: { color: "#fff", fontWeight: "800", fontSize: 14, flex: 1 },
  stop: { backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  stopText: { color: "#fff", fontWeight: "800" }
});
