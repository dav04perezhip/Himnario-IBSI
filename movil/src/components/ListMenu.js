// Opciones de un listado propio: renombrar, fecha, duplicar, enviar al grupo, compartir y borrar.
import { Share } from "react-native";
import { router } from "expo-router";
import { deleteList, duplicateList, formatListDate, getList, listShift, renameList, setListDate } from "../lib/lists";
import { groupsStore, isAdminOf, sendPersonalListToGroup } from "../lib/groups";
import { hymnByNumber } from "../lib/catalog";
import { transposeKey } from "../lib/chords";
import { isSinger } from "../lib/settings";
import { showToast } from "../lib/toast";
import { confirmSheet, showSheet } from "./Sheet";

const later = (fn) => setTimeout(fn, 350);

function isoDay(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function openDateSheet(current, onPick) {
  const today = new Date().getDay();
  const toSunday = (7 - today) % 7 || 7;
  const options = [
    { label: `Hoy (${formatListDate(isoDay(0))})`, onPress: () => onPick(isoDay(0)) },
    { label: `Mañana (${formatListDate(isoDay(1))})`, onPress: () => onPick(isoDay(1)) },
    { label: `Domingo (${formatListDate(isoDay(toSunday))})`, onPress: () => onPick(isoDay(toSunday)) },
    { label: `Miércoles (${formatListDate(isoDay((3 - today + 7) % 7 || 7))})`, onPress: () => onPick(isoDay((3 - today + 7) % 7 || 7)) },
    { label: "Escribir otra fecha…", onPress: () => later(() => showSheet({
      title: "Fecha del listado",
      inputs: [{ key: "date", label: "Año-mes-día", value: current || isoDay(0), placeholder: "2026-12-20", maxLength: 10, autoCapitalize: "none" }],
      confirmLabel: "Guardar fecha",
      onConfirm: ({ date }) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) throw new Error("Escríbela así: 2026-12-20");
        onPick(date.trim());
      }
    })) },
    current ? { label: "Quitar la fecha", destructive: true, onPress: () => onPick("") } : null
  ];
  later(() => showSheet({ title: "¿Para cuándo es?", options }));
}

export function listAsText(list) {
  const lines = list.hymns.map((n, i) => {
    const hymn = hymnByNumber(n);
    if (!hymn) return `${i + 1}. #${n}`;
    const key = isSinger() ? "" : ` (${transposeKey(hymn.originalKey, listShift(list, n), hymn.preferFlats)})`;
    const note = list.notes?.[n] ? ` — ${list.notes[n]}` : "";
    return `${i + 1}. ${hymn.number} ${hymn.title}${key}${note}`;
  });
  const date = list.date ? ` · ${formatListDate(list.date)}` : "";
  return `${list.name}${date}\n\n${lines.join("\n")}`;
}

export function openSendToGroup(list) {
  const singer = isSinger();
  const groups = groupsStore.get().groups.filter((group) => group.me && (singer || isAdminOf(group)));
  if (!groups.length) {
    showToast(singer ? "Primero únete al grupo de los músicos (pestaña Grupos)." : "Necesitas ser administrador de un grupo.");
    return;
  }
  if (!list.hymns.length) {
    showToast("El listado está vacío.");
    return;
  }
  const send = (group) => {
    const again = Boolean(list.sentTo?.[group.code]);
    if (sendPersonalListToGroup(list.id, group.code)) {
      showToast(again ? `Listado actualizado en “${group.name}”.` : `Listado enviado a “${group.name}”.`);
    }
  };
  if (groups.length === 1) {
    send(groups[0]);
    return;
  }
  later(() => showSheet({
    title: singer ? "¿A qué grupo lo envías?" : "¿A qué grupo lo copias?",
    options: groups.map((group) => ({ label: `${list.sentTo?.[group.code] ? "✓ " : ""}${group.name}`, onPress: () => send(group) }))
  }));
}

export function openListMenu(list, { onDeleted } = {}) {
  const singer = isSinger();
  const hasAdminGroup = groupsStore.get().groups.some((group) => isAdminOf(group));
  const hasGroup = groupsStore.get().groups.some((group) => group.me);
  showSheet({
    title: list.name,
    options: [
      singer && hasGroup ? { label: "🎤 Enviar a músicos", onPress: () => openSendToGroup(getList(list.id)) } : null,
      !singer && hasAdminGroup ? { label: "👥 Copiar a un grupo", onPress: () => openSendToGroup(getList(list.id)) } : null,
      {
        label: "Cambiar nombre",
        onPress: () => later(() => showSheet({
          title: "Nombre del listado",
          inputs: [{ key: "name", value: list.name, maxLength: 60 }],
          onConfirm: ({ name }) => renameList(list.id, name)
        }))
      },
      { label: list.date ? `Fecha: ${formatListDate(list.date)}` : "Ponerle fecha", onPress: () => openDateSheet(list.date, (date) => setListDate(list.id, date)) },
      {
        label: "Duplicar",
        onPress: () => {
          const copy = duplicateList(list.id);
          if (copy) router.push(`/listado/${copy.id}`);
        }
      },
      { label: "Compartir como texto", onPress: () => Share.share({ message: listAsText(getList(list.id) || list) }).catch(() => {}) },
      {
        label: "Borrar listado",
        destructive: true,
        onPress: () => later(() => confirmSheet({
          title: `¿Borrar “${list.name}”?`,
          message: "Se borra solo de este teléfono.",
          confirmLabel: "Sí, borrar",
          onConfirm: () => {
            deleteList(list.id);
            onDeleted?.();
          }
        }))
      }
    ]
  });
}
