// Un grupo: sus listados, quién está y la dirección en vivo.
import { useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import {
  deleteGroup,
  followLive,
  groupLink,
  isAdminOf,
  isOwnerOf,
  isUnfollowed,
  leaveGroup,
  listAuthor,
  removeMember,
  renameGroup,
  renameMeInGroup,
  setMemberRole,
  newListsOf,
  useGroup,
  useGroupStatus,
  useLive,
  useSeenLists
} from "../../../lib/groups";
import { formatListDate, formatLongDate, formatTime12, listsStore } from "../../../lib/lists";
import { useSettings } from "../../../lib/settings";
import { useTheme } from "../../../lib/theme";
import { Button, Card, Empty, MenuButton } from "../../../components/ui";
import { confirmSheet, showSheet } from "../../../components/Sheet";
import { showToast } from "../../../lib/toast";
import { openSendToGroup } from "../../../components/ListMenu";

const later = (fn) => setTimeout(fn, 350);

export default function GroupScreen() {
  const { code } = useLocalSearchParams();
  const t = useTheme();
  const group = useGroup(code);
  const seen = useSeenLists();
  const newIds = new Set(group ? newListsOf(group, seen).map((list) => list.id) : []);
  const status = useGroupStatus(code);
  const live = useLive();
  const singer = useSettings((s) => s.role === "cantante");
  const [tab, setTab] = useState("lists");

  if (!group) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background }}>
        <Stack.Screen options={{ title: "Grupo" }} />
        <Empty icon="👥" title="Ya no estás en este grupo." />
      </View>
    );
  }

  const admin = isAdminOf(group);
  const owner = isOwnerOf(group);
  const director = group.live ? group.members.find((m) => m.id === group.live.directorId) : null;
  const directingHere = live?.group === code && live.role === "director";
  const followingHere = live?.group === code && live.role === "follower";

  const invite = () =>
    Share.share({
      message: `Únete al grupo “${group.name}” en el Himnario IBSI.\nCódigo: ${group.code}\n${groupLink(group.code)}`
    }).catch(() => {});

  const menu = () =>
    showSheet({
      title: group.name,
      message: `Código del grupo: ${group.code}`,
      options: [
        !singer ? { label: "📨 Invitar (enviar el código)", onPress: invite } : null,
        admin ? {
          label: "Cambiar nombre del grupo",
          onPress: () => later(() => showSheet({ title: "Nombre del grupo", inputs: [{ key: "name", value: group.name, maxLength: 60 }], onConfirm: ({ name }) => renameGroup(code, name.trim()) }))
        } : null,
        {
          label: "Cambiar mi nombre en el grupo",
          onPress: () => later(() => showSheet({ title: "Tu nombre", inputs: [{ key: "name", value: group.me?.name || "", maxLength: 40, autoCapitalize: "words" }], onConfirm: ({ name }) => renameMeInGroup(code, name.trim()) }))
        },
        owner && group.members.length > 1 ? {
          label: "Salir del grupo",
          destructive: true,
          onPress: () => later(() => confirmSheet({
            title: `¿Salir de “${group.name}”?`,
            message: "El grupo no se borra: pasará a otro administrador (o a alguien al azar si no hay).",
            confirmLabel: "Sí, salir",
            onConfirm: () => leaveGroup(code)
          }))
        } : null,
        owner ? {
          label: "Eliminar el grupo",
          destructive: true,
          onPress: () => later(() => confirmSheet({
            title: `¿Eliminar “${group.name}”?`,
            message: "Se borra para todos: listados y miembros. No se puede deshacer.",
            confirmLabel: "Sí, eliminar para todos",
            onConfirm: () => deleteGroup(code)
          }))
        } : {
          label: "Salir del grupo",
          destructive: true,
          onPress: () => later(() => confirmSheet({ title: `¿Salir de “${group.name}”?`, message: "Para volver necesitarás el código otra vez.", confirmLabel: "Sí, salir", onConfirm: () => leaveGroup(code) }))
        }
      ]
    });

  const newList = () => router.push(`/grupo/${code}/nuevo`);

  const sendMine = () => {
    const mine = listsStore.get().filter((list) => list.hymns.length);
    if (!mine.length) {
      showToast("Primero haz un listado en la pestaña Listados.");
      return;
    }
    showSheet({
      title: "¿Qué listado envías?",
      options: mine.map((list) => ({ label: `${list.sentTo?.[code] ? "✓ " : ""}${list.name} (${list.hymns.length})`, onPress: () => openSendToGroup(list) }))
    });
  };

  const memberMenu = (member) => {
    if (member.id === group.me?.id || member.owner) return;
    const options = [];
    if (owner) {
      options.push(member.role === "admin"
        ? { label: "Quitar como administrador", onPress: () => setMemberRole(code, member.id, "member") }
        : { label: "Hacer administrador", onPress: () => setMemberRole(code, member.id, "admin") });
    }
    // Solo el administrador principal quita personas.
    if (owner) {
      options.push({
        label: "Quitar del grupo",
        destructive: true,
        onPress: () => later(() => confirmSheet({ title: `¿Quitar a ${member.name}?`, confirmLabel: "Sí, quitar", onConfirm: () => removeMember(code, member.id) }))
      });
    }
    if (options.length) showSheet({ title: member.name, options });
  };

  const lists = [...group.lists].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (b.updated || 0) - (a.updated || 0));

  return (
    <>
      <Stack.Screen options={{ title: group.name, headerRight: () => <MenuButton onPress={menu} /> }} />
      <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
        <View style={styles.statusRow}>
          <View style={[styles.dot, { backgroundColor: status === "online" ? "#1f8a5b" : t.border }]} />
          <Text style={{ color: t.muted, fontSize: 13 }}>
            {status === "online" ? "Conectado" : status === "connecting" ? "Conectando…" : "Sin internet: puedes ver los listados guardados"} · Código {group.code}
          </Text>
        </View>

        {singer ? (
          <Text style={[styles.hint, { color: t.muted }]}>
            Como cantante ves aquí solo los listados que tú enviaste. Los músicos los ven y pueden ajustar el tono.
          </Text>
        ) : null}

        {!singer && group.live ? (
          <Card style={{ borderColor: t.live }}>
            <Text style={[styles.liveTitle, { color: t.live }]}>🔴 En vivo</Text>
            <Text style={{ color: t.text, marginTop: 4 }}>
              {directingHere ? "Estás dirigiendo." : `${director?.name || "El director"} está dirigiendo.`}
            </Text>
            {!directingHere && !followingHere && isUnfollowed(group) ? (
              <Button label="Seguir al director" kind="live" style={{ marginTop: 10 }} onPress={() => followLive(code)} />
            ) : null}
            {followingHere ? (
              <Button label="Ver lo que muestra el director" kind="live" style={{ marginTop: 10 }} onPress={() => router.push("/en-vivo")} />
            ) : null}
          </Card>
        ) : null}

        {!singer ? (
          <View style={[styles.tabs, { backgroundColor: t.surfaceSoft }]}>
            {[["lists", "Listados"], ["members", `Miembros (${group.members.length})`]].map(([key, label]) => (
              <Pressable key={key} onPress={() => setTab(key)} style={[styles.tab, tab === key && { backgroundColor: t.surface }]}>
                <Text style={{ color: tab === key ? t.text : t.muted, fontWeight: "800" }}>{label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {tab === "lists" || singer ? (
          <>
            {!singer ? <Button label="＋ Nuevo listado" style={{ marginTop: 12 }} onPress={newList} /> : null}
            {singer ? <Button label="🎤 Enviar uno de mis listados" kind="live" style={{ marginTop: 12 }} onPress={sendMine} /> : null}
            {!lists.length ? (
              <Empty
                icon="📋"
                title="No hay listados todavía"
                text={singer ? "Envía uno de tus listados y les llegará a los músicos." : "Cualquiera del grupo puede crear el listado del servicio; todos lo verán al momento."}
              />
            ) : null}
            {lists.map((list) => (
              <Card key={list.id} onPress={() => router.push(`/grupo/${code}/listado/${list.id}`)}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={[styles.listName, { color: t.text, flexShrink: 1 }]}>{list.name}</Text>
                  {newIds.has(list.id) ? <Text style={[styles.newPill, { backgroundColor: t.accent }]}>NUEVO</Text> : null}
                </View>
                {list.note ? <Text style={[styles.note, { color: t.dark ? t.accent : "#8a6a1f" }]}>✦ {list.note}</Text> : null}
                <Text style={{ color: t.muted, fontSize: 13, marginTop: 4 }}>
                  {[
                    // La fecha solo si el nombre no la dice ya ("Alabanzas Domingo 20 de diciembre").
                    list.date && !list.name.includes(formatLongDate(list.date)) ? formatListDate(list.date) : "",
                    formatTime12(list.time),
                    `${list.items.length} alabanza${list.items.length === 1 ? "" : "s"}`
                  ].filter(Boolean).join(" · ")}
                </Text>
                {list.byName ? (
                  <Text style={[styles.tag, { color: list.singer ? t.chord : t.muted }]}>
                    {listAuthor(list)}
                  </Text>
                ) : null}
              </Card>
            ))}
          </>
        ) : (
          <>
            {group.members.map((member) => (
              <Card key={member.id} onPress={() => memberMenu(member)}>
                <View style={styles.memberRow}>
                  <View style={[styles.dot, { backgroundColor: member.online ? "#1f8a5b" : t.border }]} />
                  <Text style={[styles.memberName, { color: t.text }]}>
                    {member.name}{member.id === group.me?.id ? " (tú)" : ""}
                  </Text>
                  <Text style={{ color: t.muted, fontSize: 13 }}>
                    {[member.owner ? "Admin principal" : member.role === "admin" ? "Admin" : "", member.kind === "cantante" ? "🎤 Cantante" : ""].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              </Card>
            ))}
            {owner ? <Text style={[styles.hint, { color: t.muted }]}>Toca a alguien para hacerlo administrador o quitarlo del grupo. Pueden ser administradores todos los que quieras; solo tú puedes quitar personas, nombrar administradores y eliminar el grupo.</Text> : null}
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 140 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  hint: { fontSize: 14, marginTop: 12, lineHeight: 20 },
  liveTitle: { fontSize: 16, fontWeight: "900" },
  tabs: { flexDirection: "row", borderRadius: 12, padding: 4, marginTop: 14 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 9 },
  listName: { fontSize: 17, fontWeight: "800" },
  newPill: { flexShrink: 0, color: "#1b1b1b", fontSize: 11, fontWeight: "900", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: "hidden" },
  tag: { marginTop: 6, fontWeight: "700", fontSize: 13 },
  note: { marginTop: 3, fontWeight: "800", fontSize: 14 },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  memberName: { flex: 1, fontSize: 16, fontWeight: "700" }
});
