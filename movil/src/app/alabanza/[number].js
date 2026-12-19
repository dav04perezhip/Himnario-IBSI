// Una alabanza, abierta desde el catálogo, un listado propio o un listado del grupo.
//   /alabanza/12                         → del catálogo (tono de siempre)
//   /alabanza/12?ctx=list&listId=…       → de un listado propio (tono y nota del listado)
//   /alabanza/12?ctx=group&code=…&listId=… → de un listado del grupo (el director dirige desde aquí)
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Viewer } from "../../components/Viewer";
import { useIsAdmin } from "../../lib/admin";
import { HYMN_EDITING } from "../../lib/features";
import { openAddToList } from "../../components/AddToList";
import { showSheet } from "../../components/Sheet";
import { hymnByNumber, useCatalog } from "../../lib/catalog";
import { listShift, setListKey, useList } from "../../lib/lists";
import { getTranspose, rememberOpened, setTranspose, useSettings } from "../../lib/settings";
import {
  groupViewerList,
  isAdminOf,
  sendSignal,
  setDirectorView,
  setGroupListKey,
  startDirecting,
  useGroup,
  useLive
} from "../../lib/groups";
import { useTheme } from "../../lib/theme";
import { browseStore } from "../../lib/browse";

export default function HymnScreen() {
  const params = useLocalSearchParams();
  const number = Number(params.number);
  const ctx = params.ctx || "catalog";
  const theme = useTheme();
  const catalog = useCatalog();
  const hymn = hymnByNumber(number);
  const singer = useSettings((s) => s.role === "cantante");
  const admin = useIsAdmin();
  useSettings((s) => s.transpose[number]);
  const personal = useList(ctx === "list" ? params.listId : null);
  const group = useGroup(ctx === "group" ? params.code : null);
  const live = useLive();

  const list = ctx === "list" ? personal : ctx === "group" ? groupViewerList(group, params.listId) : null;
  const shift = list ? (ctx === "group" ? list.keys[number] ?? 0 : listShift(list, number)) : getTranspose(number);
  const directing = ctx === "group" && live?.role === "director" && live.group === params.code;

  const onShift = (next) => {
    if (ctx === "list" && personal) setListKey(personal.id, number, next);
    else if (ctx === "group" && group) setGroupListKey(group.code, params.listId, number, next);
    else setTranspose(number, next);
  };

  // Para "Abiertas hace poco" en Inicio.
  useEffect(() => {
    if (hymn) rememberOpened(number);
  }, [hymn, number]);

  // Mientras dirige: lo que tiene abierto se manda a todos.
  const listKey = list ? JSON.stringify(list) : "";
  useEffect(() => {
    if (!directing || !hymn) return;
    setDirectorView({
      hymn: number,
      shift,
      title: hymn.title,
      note: list?.notes?.[number] || "",
      listId: params.listId || "",
      list: list && list.hymns.length
        ? { name: list.name, hymns: list.hymns, keys: Object.fromEntries(list.hymns.map((n) => [n, list.keys[n] ?? 0])) }
        : null
    });
    // Solo cuando cambia lo que el director muestra (listKey resume el listado).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directing, number, shift, listKey]);

  if (!hymn) {
    return (
      <View style={[styles.empty, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: "Alabanza" }} />
        <Text style={{ color: theme.muted, fontSize: 16 }}>No se encontró esta alabanza.</Text>
      </View>
    );
  }

  // Anterior / siguiente: dentro del listado, o dentro de lo que se estaba viendo en Alabanzas
  // (con su filtro o búsqueda). Si se llegó de otro lado (Inicio), todas las alabanzas en orden.
  const browse = browseStore.get();
  const fromBrowse = ctx === "catalog" && browse.numbers.includes(number);
  const sequence = list ? list.hymns : fromBrowse ? browse.numbers : catalog.hymns.map((h) => h.number);
  const index = sequence.indexOf(number);
  const nameOf = (n) => (n ? hymnByNumber(n)?.title || "" : "");
  const nav = index >= 0 && (!list || list.hymns.length)
    ? {
        name: list ? list.name : fromBrowse ? browse.label : "Todas las alabanzas",
        index,
        total: sequence.length,
        prev: sequence[index - 1],
        next: sequence[index + 1],
        prevName: nameOf(sequence[index - 1]),
        nextName: nameOf(sequence[index + 1]),
        onGo: (n) => router.setParams({ number: String(n) })
      }
    : null;

  const canDirect = ctx === "group" && isAdminOf(group) && !singer && !directing;

  return (
    <>
      <Stack.Screen
        options={{
          title: directing ? "🔴 Dirigiendo" : hymn.mine ? `★ ${hymn.title}` : `${hymn.number}. ${hymn.title}`,
          headerRight: () => (
            <View style={styles.headerButtons}>
              {hymn.mine && !directing ? (
                <Pressable hitSlop={8} onPress={() => router.push(`/editar?number=${hymn.number}`)} style={styles.headerButton}>
                  <Text style={styles.headerText}>Editar</Text>
                </Pressable>
              ) : null}
              {HYMN_EDITING && admin && !directing && !singer && !hymn.mine ? (
                <Pressable hitSlop={8} onPress={() => router.push(`/editar?number=${hymn.number}`)} style={styles.headerButton}>
                  <Text style={styles.headerText}>Corregir</Text>
                </Pressable>
              ) : null}
              {canDirect ? (
                <Pressable hitSlop={8} onPress={() => startDirecting(group.code)} style={styles.headerButton}>
                  <Text style={styles.headerText}>Dirigir</Text>
                </Pressable>
              ) : null}
              {!list ? (
                // Si ya se abrió desde un listado, ya está en uno: no hace falta "Agregar a un listado".
                <Pressable hitSlop={8} onPress={() => openAddToList(hymn)} style={styles.headerButton} accessibilityLabel="Agregar a un listado">
                  <Text style={styles.headerPlus}>＋</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }}
      />
      <Viewer
        hymn={hymn}
        shift={singer ? 0 : shift}
        onShift={onShift}
        nav={nav}
        note={list?.notes?.[number] || ""}
        singer={singer}
        director={directing}
        onWriteSignal={() =>
          showSheet({
            title: "Mensaje para los músicos",
            inputs: [{ key: "text", placeholder: "Ej.: Coro 2 veces · Esperen la oración", maxLength: 60 }],
            confirmLabel: "Enviar a todos",
            onConfirm: ({ text }) => {
              if (text.trim()) sendSignal({ kind: "text", label: text.trim() });
            }
          })
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", paddingTop: 60 },
  headerButtons: { flexDirection: "row", alignItems: "center", gap: 14 },
  headerButton: { paddingHorizontal: 4 },
  headerText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  headerPlus: { color: "#fff", fontSize: 24, fontWeight: "700" }
});
