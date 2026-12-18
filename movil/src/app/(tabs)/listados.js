// Listados propios (guardados en este teléfono).
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { formatListDate, useLists } from "../../lib/lists";
import { useSettings } from "../../lib/settings";
import { useTheme } from "../../lib/theme";
import { Button, Card, Empty } from "../../components/ui";
import { newListWith } from "../../components/AddToList";
import { openListMenu } from "../../components/ListMenu";

export default function ListsScreen() {
  const t = useTheme();
  const lists = useLists();
  const singer = useSettings((s) => s.role === "cantante");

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
      {lists.map((list) => {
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 120 },
  row: { flexDirection: "row", alignItems: "center" },
  name: { fontSize: 17, fontWeight: "800" },
  meta: { fontSize: 13, marginTop: 4 },
  chevron: { fontSize: 28, marginLeft: 8 }
});
