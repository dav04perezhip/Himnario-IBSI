// Preferencias del teléfono: tono de cada alabanza, tamaño de letra, modo (músico o cantante),
// pantalla encendida, vibración con las señales, nombre y la clave secreta del teléfono para los grupos.
import * as Crypto from "expo-crypto";
import { createStore, readJson, useStore, writeJson } from "./store";

const KEY = "ibsi-app-settings-v1";
export const FONT_MIN = 0.7;
export const FONT_MAX = 2;

export const settingsStore = createStore({
  loaded: false,
  transpose: {},
  fontScale: 1,
  keepAwake: true,
  vibrate: true,
  theme: "auto", // "auto" | "light" | "dark"
  role: "", // "musico" | "cantante"
  roleDay: "",
  myName: "",
  secret: "",
  recent: [] // últimas alabanzas abiertas (para Inicio)
});

function persist() {
  const { loaded, ...rest } = settingsStore.get();
  writeJson(KEY, rest);
}

export function updateSettings(fields) {
  settingsStore.set((state) => ({ ...state, ...fields }));
  persist();
}

function base64Url(bytes) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += chars[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += chars[n & 63];
  }
  return out;
}

// La clave del teléfono sin cargar (ni volver a guardar) los ajustes: la usa la app en segundo plano.
export async function readSecret() {
  const saved = settingsStore.get().loaded ? settingsStore.get() : await readJson(KEY, {});
  return /^[A-Za-z0-9_-]{20,80}$/.test(saved?.secret || "") ? saved.secret : "";
}

export async function loadSettings() {
  const saved = await readJson(KEY, {});
  const next = { ...settingsStore.get(), ...(saved && typeof saved === "object" ? saved : {}), loaded: true };
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(next.secret || "")) {
    next.secret = base64Url(Crypto.getRandomBytes(24));
  }
  settingsStore.set(next);
  persist();
}

// Recuerda las últimas alabanzas abiertas (la más reciente primero).
export function rememberOpened(number) {
  const recent = settingsStore.get().recent || [];
  if (recent[0] === number) return;
  updateSettings({ recent: [number, ...recent.filter((n) => n !== number)].slice(0, 8) });
}

export function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function isSinger() {
  return settingsStore.get().role === "cantante";
}

export function useSettings(selector) {
  return useStore(settingsStore, selector);
}

export function getTranspose(number) {
  return Number(settingsStore.get().transpose[number]) || 0;
}

export function setTranspose(number, shift) {
  const next = Math.max(-11, Math.min(11, shift));
  const transpose = { ...settingsStore.get().transpose };
  if (next) transpose[number] = next;
  else delete transpose[number];
  updateSettings({ transpose });
}

export function setFontScale(value) {
  updateSettings({ fontScale: Math.round(Math.max(FONT_MIN, Math.min(FONT_MAX, value)) * 10) / 10 });
}
