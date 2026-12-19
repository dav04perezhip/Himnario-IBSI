// Un listado del grupo. Todos agregan, ordenan y cambian el tono; el administrador (o el cantante
// que lo envió) quita, pone notas, cambia el nombre y la fecha. El administrador puede dirigirlo.
import { useEffect } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { hymnByNumber, useCatalog } from "../../../../lib/catalog";
import { transposeKey } from "../../../../lib/chords";
import {
  canManageGroupList,
  deleteGroupList,
  groupItemShift,
  isAdminOf,
  markListSeen,
  moveInGroupList,
  removeFromGroupList,
  setGroupListNote,
  startDirecting,
  updateGroupList,
  useGroup,
  useLive
} from "../../../../lib/groups";
import { formatListDate, formatLongDate, formatTime12 } from "../../../../lib/lists";
import { useSettings } from "../../../../lib/settings";
import { useTheme } from "../../../../lib/theme";
import { HymnRow } from "../../../../components/HymnRow";
import { Button, Empty, MenuButton } from "../../../../components/ui";
import { confirmSheet, showSheet } from "../../../../components/Sheet";
import { openDateSheet } from "../../../../components/ListMenu";

const later = (fn) => setTimeout(fn, 350);

export default function GroupListScreen() {
  const { code, listId } = useLocalSearchParams();
  const t = useTheme();
  useCatalog();
  const group = useGroup(code);
  const live = useLive();
  const singer = useSettings((s) => s.role === "cantante");
  const list = group?.lists.find((entry) => entry.id === listId) || null;
  const exists = Boolean(list);

  // Al abrirlo deja de salir como "Nuevo".
  useEffect(() => {
    if (exists) markListSeen(String(code), String(listId));
  }, [exists, code, listId]);

  if (!list) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background }}>
        <Stack.Screen options={{ title: "Listado" }} />
        <Empty title="Este listado ya no existe." />
      </View>
    );
  }

  const manage = canManageGroupList(group, list);
  const admin = isAdminOf(group);
  const directing = live?.group === code && live.role === "director";
  const open = (n) => router.push(`/alabanza/${n}?ctx=group&code=${code}&listId=${list.id}`);

  const listMenu = () =>
    showSheet({
      title: list.name,
      options: [
        {
          label: "Cambiar nombre",
          onPress: () => later(() => showSheet({ title: "Nombre del listado", inputs: [{ key: "name", value: list.name, maxLength: 80 }], onConfirm: ({ name }) => updateGroupList(code, list.id, { name }) }))
        },
        {
          label: list.note ? `Nota: ${list.note}` : "Agregar una nota (Ej.: Cena del Señor)",
          onPress: () => later(() => showSheet({ title: "Nota del listado", inputs: [{ key: "note", value: list.note || "", placeholder: "Ej.: Cena del Señor", maxLength: 60 }], onConfirm: ({ note }) => updateGroupList(code, list.id, { note: note.trim() }) }))
        },
        { label: list.date ? `Fecha: ${formatListDate(list.date)}` : "Ponerle fecha", onPress: () => openDateSheet(list.date, (date) => updateGroupList(code, list.id, { date })) },
        {
          label: "Borrar listado",
          destructive: true,
          onPress: () => later(() => confirmSheet({
            title: `¿Borrar “${list.name}”?`,
            message: "Se borra para todo el grupo.",
            confirmLabel: "Sí, borrar",
            onConfirm: () => {
              deleteGroupList(code, list.id);
              router.back();
            }
          }))
        }
      ]
    });

  const rowMenu = (item, index) => {
    const hymn = hymnByNumber(item.n);
    showSheet({
      title: hymn ? `${hymn.number}. ${hymn.title}` : `#${item.n}`,
      options: [
        index > 0 ? { label: "↑ Subir", onPress: () => moveInGroupList(code, list, index, -1) } : null,
        index < list.items.length - 1 ? { label: "↓ Bajar", onPress: () => moveInGroupList(code, list, index, 1) } : null,
        manage ? {
          label: item.o ? "Cambiar la nota" : "Agregar una nota",
          onPress: () => later(() => showSheet({
            title: "Nota para todos",
            message: "Por ejemplo: “Coro 2 veces” o “Entra solo piano”.",
            inputs: [{ key: "text", value: item.o || "", maxLength: 200, placeholder: "Escribe la nota" }],
            onConfirm: ({ text }) => setGroupListNote(code, list.id, item.n, text)
          }))
        } : null,
        manage ? { label: "Quitar del listado", destructive: true, onPress: () => removeFromGroupList(code, list.id, item.n) } : null
      ]
    });
  };

  const direct = () => {
    if (!list.items.length) return;
    if (startDirecting(code)) open(list.items[0].n);
  };

  return (
    <>
      <Stack.Screen options={{ title: list.name, headerRight: manage ? () => <MenuButton onPress={listMenu} /> : undefined }} />
      <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
        {list.note ? <Text style={[styles.note, { color: t.dark ? t.accent : "#8a6a1f" }]}>✦ {list.note}</Text> : null}
        <Text style={[styles.meta, { color: t.muted }]}>
          {[
            group.name,
            list.date && !list.name.includes(formatLongDate(list.date)) ? formatListDate(list.date) : "",
            formatTime12(list.time),
            `${list.items.length} alabanza${list.items.length === 1 ? "" : "s"}`
          ].filter(Boolean).join(" · ")}
        </Text>
        {list.byName ? (
          <Text style={[styles.meta, { color: list.singer ? t.chord : t.muted }]}>{list.singer ? "🎤 Lo envió" : "Creado por"} {list.byName}</Text>
        ) : null}
        <View style={styles.actions}>
          <Button label="＋ Agregar" kind="soft" style={{ flex: 1 }} onPress={() => router.push(`/elegir?target=group&code=${code}&listId=${list.id}`)} />
          {list.items.length ? <Button label="▶ Abrir" style={{ flex: 1 }} onPress={() => open(list.items[0].n)} /> : null}
        </View>
        {admin && !singer && list.items.length ? (
          <Button
            label={directing ? "🔴 Estás dirigiendo · abrir" : "🔴 Dirigir este listado"}
            kind="live"
            style={{ marginTop: 10 }}
            onPress={directing ? () => open(list.items[0].n) : direct}
          />
        ) : null}
        {!list.items.length ? <Empty icon="🎵" title="Listado vacío" text="Toca “Agregar” para elegir las alabanzas." /> : null}
        {list.items.map((item, index) => {
          const hymn = hymnByNumber(item.n);
          if (!hymn) return null;
          return (
            <HymnRow
              key={item.n}
              hymn={hymn}
              subtitle={item.o ? `📝 ${item.o}` : hymn.artist}
              keyLabel={singer ? null : transposeKey(hymn.originalKey, groupItemShift(item), hymn.preferFlats)}
              onPress={() => open(item.n)}
              onLongPress={() => rowMenu(item, index)}
              right={<MenuButton color={t.muted} onPress={() => rowMenu(item, index)} />}
            />
          );
        })}
        <Text style={[styles.help, { color: t.muted }]}>
          {manage
            ? "Mantén presionada una alabanza para ordenarla, ponerle nota o quitarla. El tono se cambia dentro de la alabanza y lo ven todos."
            : "Puedes agregar alabanzas, ordenarlas y cambiar el tono. Para quitar, pídeselo al administrador."}
        </Text>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 140 },
  meta: { fontSize: 13, marginBottom: 8 },
  note: { fontSize: 16, fontWeight: "800", marginBottom: 4 },
  actions: { flexDirection: "row", gap: 10, marginTop: 4 },
  help: { fontSize: 13, marginTop: 16, lineHeight: 19 }
});
