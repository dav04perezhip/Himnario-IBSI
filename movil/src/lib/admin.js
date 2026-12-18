// Administrador: con la clave se pueden publicar alabanzas nuevas para todos y corregir las existentes.
// La clave se guarda cifrada en el teléfono (Keychain en iPhone, Keystore en Android) y el servidor
// la revisa en cada cambio. Nunca va en el código de la app.
import * as SecureStore from "expo-secure-store";
import { refreshShared, SHARED_API } from "./catalog";
import { createStore, useStore } from "./store";

const PIN_KEY = "ibsi-admin-pin";
const adminStore = createStore({ loaded: false, isAdmin: false });
let pin = "";

async function readPin() {
  try {
    return (await SecureStore.getItemAsync(PIN_KEY)) || "";
  } catch {
    return "";
  }
}

async function writePin(value) {
  try {
    if (value) await SecureStore.setItemAsync(PIN_KEY, value);
    else await SecureStore.deleteItemAsync(PIN_KEY);
  } catch {
    // En la versión web de prueba no hay almacenamiento seguro: la clave dura hasta recargar.
  }
}

export async function loadAdmin() {
  pin = await readPin();
  adminStore.set({ loaded: true, isAdmin: Boolean(pin) });
}

export function useIsAdmin() {
  return useStore(adminStore, (s) => s.isAdmin);
}

export function isAdminNow() {
  return adminStore.get().isAdmin;
}

async function call(method, path, body, withPin = pin) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${SHARED_API}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${withPin}`,
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      if (withPin === pin && pin) await signOutAdmin();
      throw new Error("La clave de administrador no es correcta.");
    }
    if (!response.ok) throw new Error(data.error || "No se pudo guardar. Intenta de nuevo.");
    return data;
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Sin conexión. Revisa el internet e intenta de nuevo.");
    if (error instanceof TypeError) throw new Error("Sin conexión. Revisa el internet e intenta de nuevo.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// Revisa la clave con el servidor y, si es correcta, la guarda en el teléfono.
export async function signInAdmin(value) {
  const clean = String(value || "").trim();
  if (!clean) throw new Error("Escribe la clave.");
  await call("GET", "/auth", null, clean);
  pin = clean;
  await writePin(clean);
  adminStore.set({ loaded: true, isAdmin: true });
}

export async function signOutAdmin() {
  pin = "";
  await writePin("");
  adminStore.set({ loaded: true, isAdmin: false });
}

function payloadOf(hymn) {
  return { title: hymn.title, artist: hymn.artist, key: hymn.originalKey, flats: hymn.preferFlats, cho: hymn.cho };
}

// Alabanza nueva para todos. Devuelve su número.
export async function publishNewHymn(hymn) {
  const data = await call("POST", "/songs", payloadOf(hymn));
  await refreshShared();
  return data.song?.number;
}

// Guardar cambios de una alabanza que ya existe: las publicadas se actualizan y las del himnario
// original se guardan como corrección (se puede volver a la original).
export async function saveHymnChanges(existing, hymn) {
  if (existing.shared && existing.id) await call("PUT", `/songs/${existing.id}`, payloadOf(hymn));
  else await call("PUT", `/fixes/${existing.number}`, payloadOf(hymn));
  await refreshShared();
  return existing.number;
}

export async function deletePublishedHymn(existing) {
  await call("DELETE", `/songs/${existing.id}`);
  await refreshShared();
}

export async function revertToOriginal(existing) {
  await call("DELETE", `/fixes/${existing.number}`);
  await refreshShared();
}
