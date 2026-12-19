// Opciones de un listado propio: renombrar, fecha, duplicar, enviar al grupo, compartir y borrar.
import { Share } from "react-native";
import { router } from "expo-router";
import { isMine } from "../lib/mine";
import { deleteList, duplicateList, formatListDate, getList, listShift, renameList, setListDate } from "../lib/lists";
import { groupsStore, isAdminOf, sendPersonalListToGroup } from "../lib/groups";
import { hymnByNumber, PUBLIC_URL, SHARED_API } from "../lib/catalog";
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
    return `${i + 1}. ${hymn.mine ? "" : `${hymn.number} `}${hymn.title}${key}${note}`;
  });
  const date = list.date ? ` · ${formatListDate(list.date)}` : "";
  return `${list.name}${date}\n\n${lines.join("\n")}`;
}

// Base64 para URL de un texto con acentos (igual que la web).
function base64Url(text) {
  const bytes = unescape(encodeURIComponent(text));
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes.charCodeAt(i);
    const b = i + 1 < bytes.length ? bytes.charCodeAt(i + 1) : NaN;
    const c = i + 2 < bytes.length ? bytes.charCodeAt(i + 2) : NaN;
    out += chars[a >> 2] + chars[((a & 3) << 4) | (isNaN(b) ? 0 : b >> 4)];
    if (!isNaN(b)) out += chars[((b & 15) << 2) | (isNaN(c) ? 0 : c >> 6)];
    if (!isNaN(c)) out += chars[c & 63];
  }
  return out;
}

function sharePayload(list) {
  const keys = Object.fromEntries(Object.entries(list.keys || {}).filter(([, v]) => v));
  const notes = Object.fromEntries(Object.entries(list.notes || {}).filter(([, v]) => v));
  const payload = {
    v: 1,
    n: String(list.name || "Listado").slice(0, 80),
    // "Mis alabanzas" no van en el enlace: quien lo abra no las tiene.
    h: list.hymns.filter((n) => !isMine(n)),
    ...(list.date ? { d: list.date } : {}),
    ...(Object.keys(keys).length ? { k: keys } : {}),
    ...(Object.keys(notes).length ? { o: notes } : {})
  };
  return payload;
}

// Enlace corto (como la web): el listado se guarda en el servidor y el enlace lleva solo su código.
// Sin internet se usa el enlace largo, que lleva el listado dentro.
export async function listShareUrl(list) {
  const payload = sharePayload(list);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(`${SHARED_API}/lists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timer);
    const data = await response.json();
    if (response.ok && data.code) return `${PUBLIC_URL}l/${data.code}`;
  } catch {
    // Se usa el enlace largo.
  }
  return `${PUBLIC_URL}#list=${base64Url(JSON.stringify(payload))}`;
}

// Mensaje para WhatsApp: nombre, fecha, solo los nombres de las alabanzas en orden
// y el enlace corto que abre el listado completo (ahí se ven los tonos).
export async function shareList(list) {
  if (!list?.hymns?.length) {
    showToast("Agrega al menos una alabanza antes de compartir.");
    return;
  }
  const items = list.hymns.map((n) => hymnByNumber(n)).filter(Boolean);
  const lines = items.map((hymn, index) => `${index + 1}. ${hymn.title}`);
  const url = await listShareUrl(list);
  // Título (y fecha si tiene), una línea libre, las alabanzas numeradas y el enlace.
  const header = [`🎶 *${list.name}*`, ...(list.date ? [formatListDate(list.date)] : [])];
  Share.share({ message: [...header, "", ...lines, "", url].join("\n") }).catch(() => {});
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
      { label: "📲 Compartir por WhatsApp", onPress: () => shareList(getList(list.id) || list) },
      { label: "Copiar como texto", onPress: () => Share.share({ message: listAsText(getList(list.id) || list) }).catch(() => {}) },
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
