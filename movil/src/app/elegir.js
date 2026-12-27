// Elegir alabanzas para agregar a un listado propio o del grupo. Toca para agregar; ✓ = ya está.
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { searchHymns, useCatalog } from "../lib/catalog";
import { MAX_ITEMS, addToList, removeFromList, useList } from "../lib/lists";
import { addToGroupList, canManageGroupList, removeFromGroupList, useGroup } from "../lib/groups";
import { showToast } from "../lib/toast";
import { useTheme } from "../lib/theme";
import { HymnRow } from "../components/HymnRow";

export default function PickScreen() {
  const { target, listId, code } = useLocalSearchParams();
  const t = useTheme();
  const { hymns } = useCatalog();
  const [query, setQuery] = useState("");
  const personal = useList(target === "list" ? listId : null);
  const group = useGroup(target === "group" ? code : null);
  const groupList = group?.lists.find((list) => list.id === listId) || null;
  // En un listado del grupo no salen "Mis alabanzas": los demás no las tienen en su teléfono.
  const forGroup = target === "group";
  const { results, snippets } = useMemo(
    () => searchHymns(forGroup ? hymns.filter((h) => !h.mine) : hymns, query),
    [hymns, query, forGroup]
  );

  const included = new Set(personal ? personal.hymns : groupList ? groupList.items.map((item) => item.n) : []);
  const canRemove = personal || canManageGroupList(group, groupList);
  const name = personal?.name || groupList?.name || "";

  const toggle = (n) => {
    if (included.has(n)) {
      if (!canRemove) {
        showToast("Solo quien hizo el listado o un administrador quita alabanzas.");
        return;
      }
      if (personal) removeFromList(personal.id, n);
      else removeFromGroupList(code, listId, n);
      return;
    }
    if (included.size >= MAX_ITEMS) {
      showToast("El listado ya está lleno.");
      return;
    }
    if (personal) addToList(personal.id, n);
    else addToGroupList(code, listId, n);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen
        options={{
          title: "Agregar alabanzas",
          headerRight: () => (
            <Pressable onPress={() => router.back()} hitSlop={10} style={{ paddingHorizontal: 10 }}>
              <Text style={styles.done}>Listo</Text>
            </Pressable>
          )
        }}
      />
      <View style={styles.searchBox}>
        <TextInput
          style={[styles.search, { backgroundColor: t.surface, borderColor: t.border, color: t.text }]}
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar por número, título o letra"
          placeholderTextColor={t.muted}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
        <Text style={[styles.count, { color: t.muted }]}>{name ? `“${name}”: ` : ""}{included.size} en el listado · toca para agregar o quitar</Text>
      </View>
      <FlatList
        data={results}
        keyExtractor={(hymn) => String(hymn.number)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const has = included.has(item.number);
          return (
            <HymnRow
              hymn={item}
              subtitle={snippets.get(item.number) ? `“${snippets.get(item.number)}”` : item.artist}
              onPress={() => toggle(item.number)}
              right={
                <View style={[styles.check, has ? { backgroundColor: t.primary, borderColor: t.primary } : { borderColor: t.border }]}>
                  <Text style={styles.checkText}>{has ? "✓" : ""}</Text>
                </View>
              }
            />
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  done: { color: "#fff", fontWeight: "800", fontSize: 16 },
  searchBox: { paddingHorizontal: 14, paddingTop: 12 },
  search: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16 },
  count: { fontSize: 13, marginTop: 8, marginLeft: 4 },
  list: { paddingHorizontal: 14, paddingBottom: 60 },
  check: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: "center", justifyContent: "center", marginLeft: 8 },
  checkText: { color: "#fff", fontWeight: "900", fontSize: 16 }
});
