// Grupos: los grupos donde estoy, unirme con un código o crear uno.
import { useEffect } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useGroups, groupsStore, newListsOf, useSeenLists } from "../../lib/groups";
import { useSettings } from "../../lib/settings";
import { useStore } from "../../lib/store";
import { useTheme } from "../../lib/theme";
import { Button, Card, Empty } from "../../components/ui";
import { openCreateSheet, openJoinSheet } from "../../components/GroupSheets";

export default function GroupsScreen() {
  const t = useTheme();
  const groups = useGroups();
  const status = useStore(groupsStore, (s) => s.status);
  const seen = useSeenLists();
  const singer = useSettings((s) => s.role === "cantante");
  const { unirme } = useLocalSearchParams();

  // Llegó un enlace de invitación (/g/CODIGO): se abre "Unirme" con el código ya puesto.
  useEffect(() => {
    if (!unirme) return;
    const timer = setTimeout(() => {
      openJoinSheet(String(unirme));
      router.setParams({ unirme: undefined });
    }, 250);
    return () => clearTimeout(timer);
  }, [unirme]);

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
      <View style={styles.actions}>
        <Button label="Unirme a un grupo" style={{ flex: 1 }} onPress={() => openJoinSheet()} />
        {!singer ? <Button label="Crear" kind="soft" style={{ flex: 0.6 }} onPress={openCreateSheet} /> : null}
      </View>
      {!groups.length ? (
        <Empty
          icon="👥"
          title="Todavía no estás en ningún grupo"
          text={singer
            ? "Únete al grupo de los músicos con el código que te den. Ahí podrás enviarles tus listados."
            : "En un grupo todos ven los mismos listados, cada uno cambia el tono para sí, y el administrador puede dirigir en vivo."}
        />
      ) : null}
      {groups.map((group) => {
        const online = status[group.code] === "online";
        const others = (group.members || []).filter((m) => m.online && m.id !== group.me?.id).length;
        const fresh = newListsOf(group, seen).length;
        return (
          <Card key={group.code} onPress={() => router.push(`/grupo/${group.code}`)}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: t.text }]}>{group.name}</Text>
                <Text style={[styles.meta, { color: t.muted }]}>
                  {[
                    group.me ? (group.me.owner ? "Admin principal" : group.me.role === "admin" ? "Administrador" : "Miembro") : "Entrando…",
                    `${group.lists.length} listado${group.lists.length === 1 ? "" : "s"}`,
                    online ? `${others} conectado${others === 1 ? "" : "s"}` : "sin conexión"
                  ].join(" · ")}
                </Text>
              </View>
              {fresh ? <Text style={[styles.live, { backgroundColor: t.accent, color: "#1b1b1b" }]}>{fresh} NUEVO{fresh === 1 ? "" : "S"}</Text> : null}
              {group.live && !singer ? <Text style={[styles.live, { backgroundColor: t.live }]}>EN VIVO</Text> : null}
              <View style={[styles.dot, { backgroundColor: online ? "#1f8a5b" : t.border }]} />
            </View>
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 120 },
  actions: { flexDirection: "row", gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  name: { fontSize: 17, fontWeight: "800" },
  meta: { fontSize: 13, marginTop: 4 },
  live: { color: "#fff", fontWeight: "900", fontSize: 11, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, overflow: "hidden" },
  dot: { width: 10, height: 10, borderRadius: 5 }
});
