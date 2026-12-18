// Listados propios (guardados en este teléfono).
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { deletePastLists, formatListDate, splitLists, useLists } from "../../lib/lists";
import { useSettings } from "../../lib/settings";
import { useTheme } from "../../lib/theme";
import { Button, Card, Empty } from "../../components/ui";
import { newListWith } from "../../components/AddToList";
import { openListMenu } from "../../components/ListMenu";
import { confirmSheet } from "../../components/Sheet";

export default function ListsScreen() {
  const t = useTheme();
  const lists = useLists();
  const singer = useSettings((s) => s.role === "cantante");
  const [tab, setTab] = useState("upcoming");
  const { upcoming, past } = splitLists(lists);
  const showing = tab === "past" && past.length ? "past" : "upcoming";
  const visible = showing === "past" ? past : upcoming;

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
      <Button label="＋ Nuevo listado" onPress={() => newListWith(null)} />
      {!lists.length ? (
        <Empty
          icon="📋"
          title="Todavía no tienes listados"
          text={singer
            ? "Haz el listado de lo que vas a cantar y envíalo a los músicos de tu grupo."
            : "Arma el listado del servicio con el tono de cada alabanza. También puedes mantener presionada una alabanza para agregarla."}
        />
      ) : null}
      {past.length ? (
        <View style={[styles.segment, { backgroundColor: t.surfaceSoft }]}>
          {[["upcoming", `Próximos (${upcoming.length})`], ["past", `Pasados (${past.length})`]].map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => setTab(value)}
              style={[styles.segmentItem, showing === value && { backgroundColor: t.surface }]}
            >
              <Text style={[styles.segmentText, { color: showing === value ? t.text : t.muted }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {showing === "upcoming" && lists.length && !upcoming.length ? (
        <Empty icon="📅" title="No hay próximos" text="Crea uno nuevo o duplica uno de los pasados." />
      ) : null}
      {visible.map((list) => {
        const sent = Object.keys(list.sentTo || {}).length;
        return (
          <Card key={list.id} onPress={() => router.push(`/listado/${list.id}`)} onLongPress={() => openListMenu(list)}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: t.text }]}>{list.name}</Text>
                <Text style={[styles.meta, { color: t.muted }]}>
                  {[formatListDate(list.date), `${list.hymns.length} alabanza${list.hymns.length === 1 ? "" : "s"}`, sent ? "enviado ✓" : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
              <Text style={[styles.chevron, { color: t.muted }]}>›</Text>
            </View>
          </Card>
        );
      })}
      {showing === "past" ? (
        <Button
          label="Borrar los pasados"
          kind="danger"
          style={{ marginTop: 6 }}
          onPress={() => confirmSheet({
            title: `¿Borrar ${past.length} listado${past.length === 1 ? "" : "s"} pasado${past.length === 1 ? "" : "s"}?`,
            message: "Se borran solo de este teléfono.",
            confirmLabel: "Sí, borrar",
            onConfirm: () => {
              deletePastLists();
              setTab("upcoming");
            }
          })}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 120 },
  row: { flexDirection: "row", alignItems: "center" },
  name: { fontSize: 17, fontWeight: "800" },
  meta: { fontSize: 13, marginTop: 4 },
  chevron: { fontSize: 28, marginLeft: 8 },
  segment: { flexDirection: "row", borderRadius: 14, padding: 4, marginTop: 14, marginBottom: 4 },
  segmentItem: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: "center" },
  segmentText: { fontSize: 14, fontWeight: "800" }
});
