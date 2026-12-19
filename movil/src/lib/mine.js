// Mis alabanzas: las que cada quien agrega en su teléfono. Solo se guardan aquí (no se suben a ningún lado),
// salvo que la persona toque "Enviar al encargado" para que se agregue al himnario para todos.
// Usan los números desde el 1001, igual que la versión web, para no chocar con las del himnario.
import { SHARED_API, setMineHymns } from "./catalog";
import { readJson, writeJson } from "./store";

export const MINE_FIRST_NUMBER = 1001;
const KEY = "ibsi-app-mine-v1";
let mine = [];

export async function loadMine() {
  const saved = await readJson(KEY, []);
  mine = (Array.isArray(saved) ? saved : [])
    .filter((h) => h && Number.isInteger(h.number) && h.number >= MINE_FIRST_NUMBER && h.title && h.cho)
    .map((h) => ({
      number: h.number,
      title: String(h.title),
      artist: String(h.artist || ""),
      originalKey: String(h.originalKey || "C"),
      preferFlats: Boolean(h.preferFlats),
      cho: String(h.cho),
      created: Number(h.created) || Date.now(),
      sentAt: Number(h.sentAt) || 0
    }));
  setMineHymns(mine);
}

function persist() {
  setMineHymns(mine);
  writeJson(KEY, mine);
}

export function isMine(number) {
  return Number(number) >= MINE_FIRST_NUMBER;
}

export function getMine(number) {
  return mine.find((h) => h.number === Number(number)) || null;
}

// Guarda una nueva o los cambios de una que ya era tuya. Devuelve su número.
export function saveMine(hymn, number = null) {
  const fields = {
    title: hymn.title,
    artist: hymn.artist || "",
    originalKey: hymn.originalKey || "C",
    preferFlats: Boolean(hymn.preferFlats),
    cho: hymn.cho
  };
  const existing = number ? getMine(number) : null;
  if (existing) {
    // Si se cambia después de enviarla, se puede volver a enviar.
    const changed = existing.cho !== fields.cho || existing.title !== fields.title;
    mine = mine.map((h) => (h.number === existing.number ? { ...h, ...fields, sentAt: changed ? 0 : h.sentAt } : h));
    persist();
    return existing.number;
  }
  const next = mine.reduce((max, h) => Math.max(max, h.number + 1), MINE_FIRST_NUMBER);
  mine = [...mine, { ...fields, number: next, created: Date.now(), sentAt: 0 }];
  persist();
  return next;
}

export function deleteMine(number) {
  mine = mine.filter((h) => h.number !== Number(number));
  persist();
}

// Manda la alabanza al encargado del himnario. Él la revisa y, si está bien, la publica para todos.
export async function sendMineToDeveloper(number, { from = "", note = "" } = {}) {
  const hymn = getMine(number);
  if (!hymn) throw new Error("No se encontró la alabanza.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${SHARED_API}/suggestions`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: hymn.title,
        artist: hymn.artist,
        key: hymn.originalKey,
        flats: hymn.preferFlats,
        cho: hymn.cho,
        from: String(from).slice(0, 40),
        note: String(note).slice(0, 200)
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "No se pudo enviar. Intenta más tarde.");
  } catch (error) {
    if (error.name === "AbortError" || error instanceof TypeError) {
      throw new Error("Para enviarla necesitas internet. Ya está guardada en tu teléfono; envíala cuando tengas conexión.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
  mine = mine.map((h) => (h.number === hymn.number ? { ...h, sentAt: Date.now() } : h));
  persist();
}
