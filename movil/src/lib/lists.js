// Listados personales (se guardan solo en este teléfono), con el tono y una nota por alabanza.
import { createStore, readJson, useStore, writeJson } from "./store";
import { getTranspose } from "./settings";

const KEY = "ibsi-app-lists-v1";
export const MAX_LISTS = 40;
export const MAX_ITEMS = 40;

export const listsStore = createStore([]);

function persist() {
  writeJson(KEY, listsStore.get());
}

export async function loadLists() {
  const saved = await readJson(KEY, []);
  listsStore.set(Array.isArray(saved) ? saved.filter((list) => list && list.id) : []);
}

export function useLists() {
  return useStore(listsStore);
}

export function useList(id) {
  return useStore(listsStore, (lists) => lists.find((list) => list.id === id) || null);
}

export function getList(id) {
  return listsStore.get().find((list) => list.id === id) || null;
}

function change(id, fn) {
  listsStore.set((lists) => lists.map((list) => (list.id === id ? { ...fn(list), updatedAt: Date.now() } : list)));
  persist();
}

export function createList(name, hymns = []) {
  const now = Date.now();
  const list = {
    id: `list-${now}-${Math.random().toString(36).slice(2, 8)}`,
    name: String(name || "").trim() || "Listado",
    hymns: [...new Set(hymns)].slice(0, MAX_ITEMS),
    keys: {},
    notes: {},
    date: "",
    sentTo: {},
    createdAt: now,
    updatedAt: now
  };
  listsStore.set((lists) => [list, ...lists].slice(0, MAX_LISTS));
  persist();
  return list;
}

// Guarda en este teléfono un listado que llegó por enlace (/l/CODIGO): nombre, fecha, tonos y notas.
export function importSharedList(shared) {
  const list = createList(shared.n, (shared.h || []).filter((n) => Number.isInteger(n)));
  const keys = Object.fromEntries(Object.entries(shared.k || {}).map(([n, v]) => [n, Math.max(-11, Math.min(11, Number(v) || 0))]).filter(([, v]) => v));
  const notes = Object.fromEntries(Object.entries(shared.o || {}).map(([n, v]) => [n, String(v).slice(0, 200)]).filter(([, v]) => v));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(shared.d || "") ? shared.d : "";
  change(list.id, (current) => ({ ...current, keys, notes, date }));
  return list.id;
}

export function renameList(id, name) {
  const clean = String(name || "").trim();
  if (clean) change(id, (list) => ({ ...list, name: clean }));
}

export function setListDate(id, date) {
  change(id, (list) => ({ ...list, date }));
}

export function deleteList(id) {
  listsStore.set((lists) => lists.filter((list) => list.id !== id));
  persist();
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Un listado ya pasó si su fecha es anterior a hoy (los que no tienen fecha nunca pasan).
export function isPastList(list) {
  return Boolean(list.date) && list.date < todayIso();
}

// Próximos: primero los que tienen fecha (el más cercano arriba), luego los sin fecha.
// Pasados: el más reciente arriba.
export function splitLists(lists) {
  const upcoming = lists
    .filter((list) => !isPastList(list))
    .sort((a, b) => {
      if (a.date && b.date) return a.date.localeCompare(b.date);
      if (a.date || b.date) return a.date ? -1 : 1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  const past = lists.filter(isPastList).sort((a, b) => b.date.localeCompare(a.date));
  return { upcoming, past };
}

export function deletePastLists() {
  listsStore.set((lists) => lists.filter((list) => !isPastList(list)));
  persist();
}

export function duplicateList(id) {
  const source = getList(id);
  if (!source) return null;
  const copy = createList(`${source.name} (copia)`, source.hymns);
  change(copy.id, (list) => ({ ...list, keys: { ...source.keys }, notes: { ...source.notes } }));
  return copy;
}

// Devuelve false si ya estaba o el listado está lleno.
export function addToList(id, number) {
  const list = getList(id);
  if (!list || list.hymns.includes(number) || list.hymns.length >= MAX_ITEMS) return false;
  change(id, (l) => ({ ...l, hymns: [...l.hymns, number] }));
  return true;
}

export function removeFromList(id, number) {
  change(id, (list) => {
    const keys = { ...list.keys };
    const notes = { ...list.notes };
    delete keys[number];
    delete notes[number];
    return { ...list, hymns: list.hymns.filter((n) => n !== number), keys, notes };
  });
}

export function moveInList(id, index, delta) {
  change(id, (list) => {
    const hymns = [...list.hymns];
    const target = index + delta;
    if (target < 0 || target >= hymns.length) return list;
    [hymns[index], hymns[target]] = [hymns[target], hymns[index]];
    return { ...list, hymns };
  });
}

export function setListKey(id, number, shift) {
  change(id, (list) => ({ ...list, keys: { ...list.keys, [number]: Math.max(-11, Math.min(11, shift)) } }));
}

export function setListNote(id, number, text) {
  change(id, (list) => {
    const notes = { ...list.notes };
    const clean = String(text || "").trim().slice(0, 200);
    if (clean) notes[number] = clean;
    else delete notes[number];
    return { ...list, notes };
  });
}

export function rememberSent(id, code, groupListId) {
  change(id, (list) => ({ ...list, sentTo: { ...(list.sentTo || {}), [code]: groupListId } }));
}

// Tono de una alabanza en un listado: el elegido para ese servicio o, si no, el de siempre.
export function listShift(list, number) {
  const value = list?.keys?.[number];
  return Number.isInteger(value) ? value : getTranspose(number);
}

const DAYS_LONG = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// "2026-12-20" → "Domingo 20 de diciembre"
export function formatLongDate(date) {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  return `${DAYS_LONG[new Date(y, m - 1, d).getDay()]} ${d} de ${MONTHS_LONG[m - 1]}`;
}

// "19:30" → "7:30 PM"
export function formatTime12(time) {
  if (!/^\d{2}:\d{2}$/.test(time || "")) return "";
  const [h, min] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(min).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function formatListDate(date) {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const days = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  const when = new Date(y, m - 1, d);
  return `${days[when.getDay()]} ${d} ${months[m - 1]}`;
}
