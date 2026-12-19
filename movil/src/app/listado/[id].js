// Un listado propio: las alabanzas en orden, con su tono y nota.
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { hymnByNumber, useCatalog } from "../../lib/catalog";
import { transposeKey } from "../../lib/chords";
import { formatListDate, listShift, moveInList, removeFromList, setListNote, useList } from "../../lib/lists";
import { useSettings } from "../../lib/settings";
import { useTheme } from "../../lib/theme";
import { HymnRow } from "../../components/HymnRow";
import { Button, Empty, MenuButton } from "../../components/ui";
import { openListMenu, openSendToGroup, shareList } from "../../components/ListMenu";
import { showSheet } from "../../components/Sheet";

const later = (fn) => setTimeout(fn, 350);

export default function ListScreen() {
  const { id } = useLocalSearchParams();
  const t = useTheme();
  useCatalog();
  useSettings((s) => s.transpose);
  const singer = useSettings((s) => s.role === "cantante");
  const list = useList(id);

  if (!list) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background }}>
        <Stack.Screen options={{ title: "Listado" }} />
        <Empty title="Este listado ya no existe." />
      </View>
    );
  }

  const open = (n) => router.push(`/alabanza/${n}?ctx=list&listId=${list.id}`);

  const rowMenu = (n, index) => {
    const hymn = hymnByNumber(n);
    showSheet({
      title: hymn ? (hymn.mine ? `★ ${hymn.title}` : `${hymn.number}. ${hymn.title}`) : `#${n}`,
      options: [
        index > 0 ? { label: "↑ Subir", onPress: () => moveInList(list.id, index, -1) } : null,
        index < list.hymns.length - 1 ? { label: "↓ Bajar", onPress: () => moveInList(list.id, index, 1) } : null,
        {
          label: list.notes?.[n] ? "Cambiar la nota" : "Agregar una nota",
          onPress: () => later(() => showSheet({
            title: "Nota para esta alabanza",
            message: "Por ejemplo: “Coro 2 veces” o “Entra solo piano”.",
            inputs: [{ key: "text", value: list.notes?.[n] || "", maxLength: 200, placeholder: "Escribe la nota" }],
            onConfirm: ({ text }) => setListNote(list.id, n, text)
          }))
        },
        { label: "Quitar del listado", destructive: true, onPress: () => removeFromList(list.id, n) }
      ]
    });
  };

  return (
    <>
      <Stack.Screen options={{ title: list.name, headerRight: () => <MenuButton onPress={() => openListMenu(list, { onDeleted: () => router.back() })} /> }} />
      <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
        <Text style={[styles.meta, { color: t.muted }]}>
          {[formatListDate(list.date), `${list.hymns.length} alabanza${list.hymns.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
          {"  ·  "}Mantén presionada una para ordenar, poner nota o quitar.
        </Text>
        <View style={styles.actions}>
          <Button label="＋ Agregar" kind="soft" style={{ flex: 1 }} onPress={() => router.push(`/elegir?target=list&listId=${list.id}`)} />
          {list.hymns.length ? <Button label="▶ Empezar" style={{ flex: 1 }} onPress={() => open(list.hymns[0])} /> : null}
        </View>
        {list.hymns.length ? (
          <Button label="📲 Compartir por WhatsApp" kind="soft" style={{ marginTop: 10 }} onPress={() => shareList(list)} />
        ) : null}
        {singer && list.hymns.length ? (
          <Button
            label={Object.keys(list.sentTo || {}).length ? "🎤 Enviar los cambios a músicos" : "🎤 Enviar a músicos"}
            kind="live"
            style={{ marginTop: 10 }}
            onPress={() => openSendToGroup(list)}
          />
        ) : null}
        {!list.hymns.length ? <Empty icon="🎵" title="Listado vacío" text="Toca “Agregar” para elegir las alabanzas." /> : null}
        {list.hymns.map((n, index) => {
          const hymn = hymnByNumber(n);
          if (!hymn) return null;
          return (
            <HymnRow
              key={n}
              hymn={hymn}
              subtitle={list.notes?.[n] ? `📝 ${list.notes[n]}` : hymn.artist}
              keyLabel={singer ? null : transposeKey(hymn.originalKey, listShift(list, n), hymn.preferFlats)}
              onPress={() => open(n)}
              onLongPress={() => rowMenu(n, index)}
              right={<MenuButton color={t.muted} onPress={() => rowMenu(n, index)} />}
            />
          );
        })}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 140 },
  meta: { fontSize: 13, marginBottom: 10, lineHeight: 18 },
  actions: { flexDirection: "row", gap: 10 }
});
