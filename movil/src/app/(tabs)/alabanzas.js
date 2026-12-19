// Alabanzas: todas, con búsqueda por número, título o letra, y filtro por categoría.
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Tabs, router, useLocalSearchParams } from "expo-router";
import { searchHymns, useCatalog } from "../../lib/catalog";
import { transposeKey } from "../../lib/chords";
import { useSettings } from "../../lib/settings";
import { useTheme } from "../../lib/theme";
import { HymnRow } from "../../components/HymnRow";
import { setBrowse } from "../../lib/browse";
import { HYMN_EDITING } from "../../lib/features";
import { openAddToList } from "../../components/AddToList";

export default function CatalogScreen() {
  const theme = useTheme();
  const { hymns, categories } = useCatalog();
  const transpose = useSettings((s) => s.transpose);
  const singer = useSettings((s) => s.role === "cantante");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const searchRef = useRef(null);
  const { buscar } = useLocalSearchParams();

  // Desde Inicio, tocar el buscador abre esta pantalla lista para escribir.
  useEffect(() => {
    if (!buscar) return;
    const timer = setTimeout(() => {
      searchRef.current?.focus();
      router.setParams({ buscar: undefined });
    }, 200);
    return () => clearTimeout(timer);
  }, [buscar]);

  // Originales = las del himnario; Nuevas = las que publicaron los administradores.
  // Mis alabanzas = las que la persona guardó en su teléfono.
  const hasNew = hymns.some((h) => h.shared);
  const hasMine = hymns.some((h) => h.mine);
  const chips = [
    { id: "", name: "Todas" },
    ...(hasMine ? [{ id: "__mine", name: "★ Mis alabanzas" }] : []),
    ...(hasNew ? [{ id: "__orig", name: "Originales" }, { id: "__new", name: "Nuevas" }] : []),
    ...categories
  ];

  const { results, snippets } = useMemo(() => {
    let base = hymns;
    if (category === "__mine") base = hymns.filter((h) => h.mine);
    else if (category === "__orig") base = hymns.filter((h) => !h.shared && !h.mine);
    else if (category === "__new") base = hymns.filter((h) => h.shared);
    else {
      const active = categories.find((c) => c.id === category);
      if (active) base = hymns.filter((h) => active.numbers.has(h.number));
    }
    return searchHymns(base, query);
  }, [hymns, categories, category, query]);

  return (
    <View style={styles.screen}>
      <Tabs.Screen
        options={{
          // Cualquiera puede agregar una alabanza suya ("Mis alabanzas"); con la edición de administrador
          // encendida, "Agregar" publica para todos.
          headerRight: () => (
            <Pressable
              hitSlop={8}
              onPress={() => router.push(HYMN_EDITING && !singer ? "/editar" : "/editar?mine=1")}
              style={styles.headerAdd}
              accessibilityLabel="Agregar una alabanza"
            >
              <Text style={styles.headerAddText}>＋ Agregar</Text>
            </Pressable>
          )
        }}
      />
      <View style={styles.searchBox}>
        <TextInput
          ref={searchRef}
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar por número, título o letra"
          placeholderTextColor={theme.muted}
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {chips.map((c) => (
            <Pressable key={c.id || "all"} onPress={() => setCategory(c.id)} style={[styles.chip, category === c.id && styles.chipActive]}>
              <Text style={[styles.chipText, category === c.id && styles.chipTextActive]}>{c.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <Text style={styles.count}>
        {query.trim() || category ? `${results.length} de ${hymns.length}` : `${hymns.length} alabanzas`}
      </Text>
      <FlatList
        data={results}
        keyExtractor={(hymn) => String(hymn.number)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        initialNumToRender={20}
        ListEmptyComponent={<Text style={styles.empty}>No se encontró ninguna alabanza.</Text>}
        renderItem={({ item }) => (
          <HymnRow
            hymn={item}
            subtitle={snippets.get(item.number) ? `“${snippets.get(item.number)}”` : item.artist}
            keyLabel={singer ? null : transposeKey(item.originalKey, Number(transpose[item.number]) || 0, item.preferFlats)}
            onPress={() => {
              // Se recuerda el filtro o la búsqueda para poder pasar a la anterior/siguiente.
              const chip = chips.find((c) => c.id === category);
              const label = query.trim()
                ? `Búsqueda “${query.trim()}”`
                : category ? chip?.name || "Alabanzas" : "Todas las alabanzas";
              setBrowse(label, results.map((h) => h.number));
              router.push(`/alabanza/${item.number}?ctx=catalog`);
            }}
            onLongPress={() => openAddToList(item)}
          />
        )}
      />
    </View>
  );
}

function makeStyles(t) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.background },
    searchBox: { paddingHorizontal: 14, paddingTop: 12 },
    search: {
      backgroundColor: t.surface,
      borderColor: t.border,
      borderWidth: 1,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 16,
      color: t.text
    },
    chips: { paddingHorizontal: 14, paddingTop: 10, gap: 8 },
    headerAdd: { marginRight: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.16)" },
    headerAddText: { color: t.onPrimary, fontSize: 15, fontWeight: "800" },
    chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
    chipActive: { backgroundColor: t.primary, borderColor: t.primary },
    chipText: { color: t.text, fontWeight: "600", fontSize: 14 },
    chipTextActive: { color: t.onPrimary },
    count: { color: t.muted, fontSize: 13, marginTop: 8, marginLeft: 18 },
    list: { paddingHorizontal: 14, paddingBottom: 120 },
    empty: { textAlign: "center", color: t.muted, marginTop: 40, fontSize: 15 }
  });
}
