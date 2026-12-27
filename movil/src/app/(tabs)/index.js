// Inicio: lo que se usa hoy, a la mano. Saludo, buscador, quién está dirigiendo,
// el próximo listado, accesos rápidos y las alabanzas abiertas hace poco.
import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { hymnByNumber, useCatalog } from "../../lib/catalog";
import { formatListDate, formatTime12, splitLists, useLists } from "../../lib/lists";
import { followLive, newListsOf, useGroups, useLive, useSeenLists } from "../../lib/groups";
import { useSettings } from "../../lib/settings";
import { useTheme } from "../../lib/theme";
import { Button, Card } from "../../components/ui";
import { newListWith } from "../../components/AddToList";
import { shareList } from "../../components/ListMenu";
import { openJoinSheet } from "../../components/GroupSheets";

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function greeting(now) {
  const h = now.getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

const newListSheet = () => newListWith(null);

export default function HomeScreen() {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  useCatalog();
  const lists = useLists();
  const groups = useGroups();
  const live = useLive();
  const seen = useSeenLists();
  const myName = useSettings((s) => s.myName);
  const recent = useSettings((s) => s.recent || []);

  const now = new Date();
  const today = `${DAYS[now.getDay()]} ${now.getDate()} de ${MONTHS[now.getMonth()]}`;
  const next = splitLists(lists).upcoming[0] || null;
  const nextHymns = next ? next.hymns.map((n) => hymnByNumber(n)).filter(Boolean) : [];
  const recentHymns = recent.map((n) => hymnByNumber(n)).filter(Boolean).slice(0, 6);

  // Alguien de mis grupos está dirigiendo ahora (y no soy yo).
  const liveGroup = groups.find((g) => g.live && g.live.directorId !== g.me?.id) || null;
  const director = liveGroup ? liveGroup.members?.find((m) => m.id === liveGroup.live.directorId) : null;
  const following = Boolean(liveGroup && live?.group === liveGroup.code && live.role === "follower");

  // Avisos: listados que crearon otros en mis grupos y que todavía no abro.
  const notices = groups
    .flatMap((group) => newListsOf(group, seen).map((list) => ({ group, list })))
    .sort((a, b) => (b.list.created || 0) - (a.list.created || 0));

  const shortcuts = [
    { icon: "musical-notes", label: "Alabanzas", onPress: () => router.navigate("/alabanzas") },
    { icon: "list", label: "Listados", onPress: () => router.navigate("/listados") },
    { icon: "people", label: "Grupos", onPress: () => router.navigate("/grupos") },
    { icon: "add", label: "Nuevo listado", onPress: newListSheet }
  ];

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
      <Text style={styles.date}>{today}</Text>
      <Text style={styles.hello}>{greeting(now)}{myName ? `, ${myName.split(" ")[0]}` : ""}</Text>

      <Pressable
        onPress={() => router.navigate({ pathname: "/alabanzas", params: { buscar: "1" } })}
        style={({ pressed }) => [styles.search, pressed && { opacity: 0.7 }]}
        accessibilityRole="search"
      >
        <Ionicons name="search" size={18} color={t.muted} />
        <Text style={styles.searchText}>Buscar por número, título o letra</Text>
      </Pressable>

      {liveGroup ? (
        <Pressable
          onPress={() => {
            if (!following) followLive(liveGroup.code);
            router.push("/en-vivo");
          }}
          style={({ pressed }) => [styles.live, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name="radio" size={22} color="#fff" />
          <View style={{ flex: 1 }}>
            <Text style={styles.liveTitle}>{director?.name || "Alguien"} está dirigiendo</Text>
            <Text style={styles.liveText}>{liveGroup.name} · en vivo</Text>
          </View>
          <Text style={styles.liveAction}>{following ? "Ver" : "Seguir"}</Text>
        </Pressable>
      ) : null}

      {notices.length ? (
        <>
          <Text style={styles.section}>Avisos</Text>
          {notices.slice(0, 4).map(({ group, list }) => (
            <Pressable
              key={`${group.code}-${list.id}`}
              onPress={() => router.push(`/grupo/${group.code}/listado/${list.id}`)}
              style={({ pressed }) => [styles.notice, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="notifications" size={20} color={t.dark ? t.accent : "#8a6a1f"} />
              <View style={{ flex: 1 }}>
                <Text style={styles.noticeTitle} numberOfLines={1}>{list.name}</Text>
                <Text style={styles.noticeText} numberOfLines={1}>
                  {[list.byName ? `Listado hecho por ${list.byName}` : "Listado nuevo", group.name, list.time ? formatTime12(list.time) : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
              <Text style={styles.noticeAction}>Ver</Text>
            </Pressable>
          ))}
          {notices.length > 4 ? <Text style={styles.small}>Y {notices.length - 4} más en Grupos.</Text> : null}
        </>
      ) : null}

      <Text style={styles.section}>{next ? "Tu próximo listado" : "Empieza aquí"}</Text>
      {next ? (
        <Card onPress={() => router.push(`/listado/${next.id}`)}>
          <View style={styles.rowBetween}>
            <Text style={styles.listName} numberOfLines={1}>{next.name}</Text>
            {next.date ? <Text style={styles.small}>{formatListDate(next.date)}</Text> : null}
          </View>
          <Text style={styles.listPreview} numberOfLines={2}>
            {nextHymns.length
              ? nextHymns.slice(0, 3).map((h, i) => `${i + 1}. ${h.title}`).join(" · ") + (nextHymns.length > 3 ? ` · +${nextHymns.length - 3}` : "")
              : "Todavía no tiene alabanzas."}
          </Text>
          <View style={styles.actions}>
            {nextHymns.length ? (
              <>
                <Button label="▶ Empezar" style={{ flex: 1 }} onPress={() => router.push(`/alabanza/${nextHymns[0].number}?ctx=list&listId=${next.id}`)} />
                <Button label="Compartir" kind="soft" style={{ flex: 1 }} onPress={() => shareList(next)} />
              </>
            ) : (
              <Button label="＋ Agregar alabanzas" style={{ flex: 1 }} onPress={() => router.push(`/elegir?target=list&listId=${next.id}`)} />
            )}
          </View>
        </Card>
      ) : (
        <Card>
          <Text style={styles.listName}>Arma el listado del próximo culto</Text>
          <Text style={styles.listPreview}>Elige las alabanzas, su tono y compártelo por WhatsApp o con tu grupo.</Text>
          <View style={styles.actions}>
            <Button label="Crear listado" style={{ flex: 1 }} onPress={newListSheet} />
            {!groups.length ? <Button label="Unirme a un grupo" kind="soft" style={{ flex: 1 }} onPress={() => openJoinSheet()} /> : null}
          </View>
        </Card>
      )}

      <View style={styles.grid}>
        {shortcuts.map((s) => (
          <Pressable key={s.label} onPress={s.onPress} style={({ pressed }) => [styles.tile, pressed && { opacity: 0.6 }]}>
            <View style={styles.tileIcon}>
              <Ionicons name={s.icon} size={22} color={t.primaryText} />
            </View>
            <Text style={styles.tileText} numberOfLines={1}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      {recentHymns.length ? (
        <>
          <Text style={styles.section}>Abiertas hace poco</Text>
          <View style={styles.chips}>
            {recentHymns.map((h) => (
              <Pressable key={h.number} onPress={() => router.push(`/alabanza/${h.number}`)} style={({ pressed }) => [styles.chip, pressed && { opacity: 0.6 }]}>
                <Text style={styles.chipText} numberOfLines={1}>
                  <Text style={styles.chipNumber}>{h.mine ? "★" : h.number}</Text> · {h.title}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

function makeStyles(t) {
  return StyleSheet.create({
    content: { padding: 16, paddingBottom: 120 },
    date: { color: t.muted, fontSize: 14 },
    hello: { color: t.text, fontSize: 26, fontWeight: "800", marginTop: 2, marginBottom: 14 },
    search: {
      flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: t.surface, borderColor: t.border,
      borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12
    },
    searchText: { color: t.muted, fontSize: 15 },
    live: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: t.live, borderRadius: 14, padding: 14, marginTop: 14 },
    liveTitle: { color: "#fff", fontSize: 16, fontWeight: "800" },
    liveText: { color: "rgba(255,255,255,0.85)", fontSize: 13, marginTop: 1 },
    liveAction: { color: "#fff", fontSize: 15, fontWeight: "800" },
    section: { color: t.muted, fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginTop: 22, marginBottom: 8 },
    rowBetween: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 },
    listName: { color: t.text, fontSize: 17, fontWeight: "800", flexShrink: 1 },
    small: { color: t.muted, fontSize: 13 },
    notice: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: t.surface,
      borderColor: t.dark ? t.accent : "#d9b765",
      borderWidth: 1,
      borderRadius: 14,
      padding: 12,
      marginBottom: 8
    },
    noticeTitle: { color: t.text, fontSize: 16, fontWeight: "800" },
    noticeText: { color: t.muted, fontSize: 13, marginTop: 2 },
    noticeAction: { color: t.dark ? t.accent : "#8a6a1f", fontWeight: "800", fontSize: 15 },
    listPreview: { color: t.muted, fontSize: 14, marginTop: 4, lineHeight: 20 },
    actions: { flexDirection: "row", gap: 10, marginTop: 12 },
    grid: { flexDirection: "row", gap: 10, marginTop: 18 },
    tile: { flex: 1, alignItems: "center" },
    tileIcon: {
      width: "100%", alignItems: "center", paddingVertical: 14, borderRadius: 14,
      backgroundColor: t.surfaceSoft, marginBottom: 6
    },
    tileText: { color: t.text, fontSize: 12, fontWeight: "700" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: { backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, maxWidth: "100%" },
    chipText: { color: t.text, fontSize: 14 },
    chipNumber: { color: t.primaryText, fontWeight: "800" }
  });
}
