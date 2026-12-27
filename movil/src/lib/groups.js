// Grupos: listados compartidos y dirección en vivo. Habla con el mismo servidor y de la misma forma
// que la versión web, así que iPhone, Android y la web están en los mismos grupos.
//
// No hay cuentas: cada teléfono tiene una clave secreta propia (Ajustes) y el servidor lo reconoce por ella.
import { AppState } from "react-native";
import { ensureHymns, PUBLIC_URL, SHARED_API } from "./catalog";
import { createStore, readJson, useStore, writeJson } from "./store";
import { isSinger, settingsStore, updateSettings } from "./settings";
import { showToast } from "./toast";
import { getList, rememberSent } from "./lists";
import { MINE_FIRST_NUMBER } from "./mine";
import { showSheet } from "../components/Sheet";

const KEY = "ibsi-app-groups-v1";
const WS_BASE = SHARED_API.replace(/^http/, "ws");
export const MAX_LOCAL_GROUPS = 8;

export const groupsStore = createStore({ groups: [], status: {} });
// Sesión en vivo de este teléfono: { group, role: "director" | "follower", state, localKeys, status }
export const liveStore = createStore(null);
// Última señal para mostrar encima de la letra: { signal, own }
export const signalStore = createStore(null);

const conns = new Map();
const unfollowed = {};
const pendingCreates = new Map();

// ---------- Estado guardado ----------

// ---------- Avisos: listados nuevos del grupo ----------
// Se recuerda qué listados ya vio la persona. Uno que creó otro y que todavía no abrió es "nuevo":
// sale en Inicio, en la pestaña Grupos (con un numerito) y con la etiqueta "Nuevo" en el grupo.
const SEEN_KEY = "ibsi-app-seen-lists-v1";
const seenStore = createStore({});

export function useSeenLists() {
  return useStore(seenStore);
}

// Listados nuevos de un grupo (creados por otro y sin abrir). Si el grupo nunca se había
// sincronizado en este teléfono, nada es nuevo (al unirse no se marcan todos los viejos).
export function newListsOf(group, seen) {
  const ids = seen[group.code];
  if (!ids || !group.me) return [];
  return group.lists.filter((list) => !ids.includes(list.id) && list.by !== group.me.id);
}

export function markListSeen(code, id) {
  const ids = seenStore.get()[code];
  if (!ids || ids.includes(id)) return;
  seenStore.set((state) => ({ ...state, [code]: [...ids, id] }));
  writeJson(SEEN_KEY, seenStore.get());
}

function seedSeen(code, lists) {
  const state = seenStore.get();
  // Se guardan solo los que siguen existiendo, para que no crezca para siempre.
  const ids = state[code] ? state[code].filter((id) => lists.some((list) => list.id === id)) : lists.map((list) => list.id);
  if (state[code] && ids.length === state[code].length) return undefined;
  seenStore.set({ ...state, [code]: ids });
  return writeJson(SEEN_KEY, seenStore.get());
}

export async function loadGroups() {
  const saved = await readJson(KEY, []);
  const seen = await readJson(SEEN_KEY, {});
  seenStore.set(seen && typeof seen === "object" ? seen : {});
  const groups = (Array.isArray(saved) ? saved : [])
    .filter((group) => group && /^[A-Z0-9]{6}$/.test(group.code))
    .slice(0, MAX_LOCAL_GROUPS)
    .map((group) => ({
      code: group.code,
      name: String(group.name || "Grupo"),
      me: group.me || null,
      members: Array.isArray(group.members) ? group.members.map((m) => ({ ...m, online: false })) : [],
      lists: Array.isArray(group.lists) ? group.lists : [],
      live: null
    }));
  groupsStore.set({ groups, status: {} });
}

function persist() {
  return writeJson(KEY, groupsStore.get().groups.map(({ code, name, me, members, lists }) => ({ code, name, me, members, lists })));
}

export function getGroup(code) {
  return groupsStore.get().groups.find((group) => group.code === code) || null;
}

function setGroup(code, fields) {
  groupsStore.set((state) => {
    const exists = state.groups.some((group) => group.code === code);
    const groups = exists
      ? state.groups.map((group) => (group.code === code ? { ...group, ...(typeof fields === "function" ? fields(group) : fields) } : group))
      : [...state.groups, { code, name: "Grupo", me: null, members: [], lists: [], live: null, ...(typeof fields === "function" ? {} : fields) }];
    return { ...state, groups };
  });
}

function setStatus(code, status) {
  groupsStore.set((state) => ({ ...state, status: { ...state.status, [code]: status } }));
}

export function useGroups() {
  return useStore(groupsStore, (state) => state.groups);
}

export function useGroup(code) {
  return useStore(groupsStore, (state) => state.groups.find((group) => group.code === code) || null);
}

export function useGroupStatus(code) {
  return useStore(groupsStore, (state) => state.status[code] || "offline");
}

export function useLive() {
  return useStore(liveStore);
}

export function useSignal() {
  return useStore(signalStore);
}

export function isAdminOf(group) {
  return group?.me?.role === "admin";
}

export function isOwnerOf(group) {
  return Boolean(group?.me?.owner);
}

export function groupItemShift(item) {
  return Number.isInteger(item?.k) ? item.k : 0;
}

// Cada quien maneja los listados que hizo; los administradores, todos.
export function canManageGroupList(group, list) {
  return isAdminOf(group) || (list && list.by === group?.me?.id);
}

// "Listado hecho por Ana" (los que envía un cantante llevan el micrófono).
export function listAuthor(list) {
  return list?.byName ? `${list.singer ? "🎤 " : ""}Listado hecho por ${list.byName}` : "";
}

// ---------- Con la app cerrada ----------

// Todos los listados nuevos (de otra persona y sin abrir) de mis grupos.
export function allNewLists() {
  const seen = seenStore.get();
  return groupsStore.get().groups.flatMap((group) => newListsOf(group, seen).map((list) => ({ group, list })));
}

// Baja los listados de cada grupo y los guarda en el teléfono.
export async function syncListsInBackground(secret) {
  if (!groupsStore.get().groups.length) await loadGroups();
  for (const { code } of groupsStore.get().groups) {
    const data = await fetchGroupLists(code, secret);
    const group = getGroup(code);
    // Si mientras tanto se abrió la app, manda lo que llegó por la conexión del grupo.
    // (No se mira el estado "online": con el teléfono dormido puede haberse quedado así sin estarlo.)
    if (!data || !group?.me || AppState.currentState === "active") continue;
    setGroup(code, { name: data.name, lists: data.lists });
    await seedSeen(code, data.lists);
    await persist();
  }
  await ensureHymns(groupsStore.get().groups.flatMap((group) => group.lists.flatMap((list) => list.items.map((item) => item.n))));
}

async function fetchGroupLists(code, secret) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${SHARED_API}/groups/${code}/lists`, {
      headers: { Authorization: `Bearer ${secret}` },
      signal: controller.signal
    });
    if (!response.ok) return null; // si ya no es del grupo, se le avisa al abrir la app
    const data = await response.json();
    return Array.isArray(data.lists) ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Conexión ----------

const PING_MS = 25000;
const PONG_WAIT_MS = 4000;

export function connectAllGroups() {
  groupsStore.get().groups.forEach((group) => connectGroup(group.code));
}

export function connectGroup(code, { joinName = "" } = {}) {
  let conn = conns.get(code);
  if (!conn) {
    conn = { code, ws: null, retries: 0, directing: false, pendingSend: {} };
    conns.set(code, conn);
  }
  if (joinName) conn.joinName = joinName;
  conn.closed = false;
  clearTimeout(conn.retryTimer);
  clearInterval(conn.pingTimer);
  if (conn.ws) {
    try { conn.ws.close(); } catch { /* ya cerrada */ }
  }

  let ws;
  try {
    ws = new WebSocket(`${WS_BASE}/groups/${code}/ws`);
  } catch {
    scheduleReconnect(conn);
    return;
  }
  conn.ws = ws;
  conn.heard = Date.now();
  setStatus(code, "connecting");

  ws.onopen = () => {
    if (conn.ws !== ws) return;
    const { secret, role } = settingsStore.get();
    ws.send(JSON.stringify({ type: "auth", secret, name: conn.joinName || "", mode: role === "cantante" ? "cantante" : "musico" }));
    conn.pingTimer = setInterval(() => {
      if (ws.readyState === 1) checkAlive(conn);
    }, PING_MS);
  };

  ws.onmessage = (event) => {
    if (conn.ws !== ws) return;
    conn.heard = Date.now();
    if (event.data === "pong") return;
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    handleMessage(conn, message);
  };

  ws.onclose = (event) => {
    if (conn.ws !== ws) return;
    clearInterval(conn.pingTimer);
    setStatus(code, "offline");
    if (conn.closed) return;
    if (event.code === 4004) {
      removeGroupLocally(code, "Ese grupo ya no existe.");
      return;
    }
    if (event.code === 4003) {
      removeGroupLocally(code, conn.joinName ? "No se pudo entrar al grupo." : "Ya no eres parte de ese grupo.");
      return;
    }
    const live = liveStore.get();
    if (live?.group === code) liveStore.set({ ...live, status: "offline" });
    scheduleReconnect(conn);
  };
}

function scheduleReconnect(conn) {
  const delay = Math.min(20000, 1000 * 2 ** conn.retries);
  conn.retries += 1;
  clearTimeout(conn.retryTimer);
  conn.retryTimer = setTimeout(() => {
    if (conns.get(conn.code) === conn && !conn.closed) connectGroup(conn.code);
  }, delay);
}

// A veces la conexión se muere sin avisar (el teléfono durmió o cambió de red) y dejarían de llegar
// los listados: si el servidor no contesta el "ping", se conecta de nuevo.
function checkAlive(conn) {
  const ws = conn.ws;
  const asked = Date.now();
  ws.send("ping");
  clearTimeout(conn.pongTimer);
  conn.pongTimer = setTimeout(() => {
    if (conn.ws === ws && !conn.closed && conn.heard < asked) connectGroup(conn.code);
  }, PONG_WAIT_MS);
}

// Al volver a la app (estaba en segundo plano): reconectar lo que se cortó.
export function reconnectGroupsIfNeeded() {
  conns.forEach((conn, code) => {
    const ws = conn.ws;
    if (!conn.closed && (!ws || ws.readyState >= 2)) {
      conn.retries = 0;
      connectGroup(code);
    } else if (!conn.closed && ws.readyState === 1) {
      checkAlive(conn);
    }
  });
}

export function disconnectGroup(code) {
  const conn = conns.get(code);
  if (!conn) return;
  conn.closed = true;
  clearTimeout(conn.retryTimer);
  clearTimeout(conn.pongTimer);
  clearInterval(conn.pingTimer);
  try { conn.ws?.close(1000); } catch { /* ya cerrada */ }
  conns.delete(code);
  setStatus(code, "offline");
}

export function groupSend(code, message, { quiet = false } = {}) {
  const conn = conns.get(code);
  if (groupsStore.get().status[code] === "online" && conn?.ws?.readyState === 1) {
    conn.ws.send(JSON.stringify(message));
    return true;
  }
  if (!quiet) showToast("Sin conexión con el grupo. Revisa tu internet e intenta de nuevo.");
  return false;
}

function removeGroupLocally(code, message) {
  disconnectGroup(code);
  if (liveStore.get()?.group === code) endLiveLocally("");
  groupsStore.set((state) => ({ ...state, groups: state.groups.filter((group) => group.code !== code) }));
  persist();
  if (message) showToast(message);
}

// Aviso cuando el grupo pasa a esta persona (el administrador principal anterior salió o dejó de usar la app).
function showNewOwnerNotice(code, name) {
  showSheet({
    title: "Ahora eres el administrador principal",
    message:
      `El grupo “${name}” pasó a ti porque el administrador principal anterior salió o dejó de usar la app. Ahora puedes:\n\n` +
      "• Hacer administradores a otros o quitarles ese permiso\n• Quitar personas del grupo\n• Crear listados y dirigir\n• Eliminar el grupo",
    options: [{ label: "Entendido", onPress: () => groupSend(code, { type: "owner:seen" }) }],
    onCancel: () => groupSend(code, { type: "owner:seen" })
  });
}

function handleMessage(conn, message) {
  const code = conn.code;
  const group = getGroup(code);
  switch (message.type) {
    case "snapshot": {
      setGroup(code, {
        name: message.group.name,
        me: message.me,
        members: message.members,
        lists: message.lists,
        live: message.live
      });
      conn.retries = 0;
      setStatus(code, "online");
      seedSeen(code, message.lists);
      if (conn.joinName) showToast(`Ya estás en el grupo “${message.group.name}”.`);
      conn.joinName = "";
      persist();
      syncGroupLive(code);
      if (message.me?.ownerNotice) showNewOwnerNotice(code, message.group.name);
      return;
    }
    case "members": {
      if (!group) return;
      const mine = message.members.find((member) => member.id === group.me?.id);
      let me = group.me;
      if (mine && me && (mine.role !== me.role || mine.owner !== Boolean(me.owner))) {
        showToast(mine.role === "admin" ? `Ahora eres administrador de “${group.name}”.` : `Ya no eres administrador de “${group.name}”.`);
        me = { ...me, role: mine.role, owner: mine.owner };
      }
      setGroup(code, { members: message.members, me });
      persist();
      return;
    }
    case "group":
      if (!group) return;
      setGroup(code, { name: message.group.name });
      persist();
      return;
    case "list": {
      if (!group) return;
      setGroup(code, (g) => {
        const exists = g.lists.some((list) => list.id === message.list.id);
        return { lists: exists ? g.lists.map((list) => (list.id === message.list.id ? message.list : list)) : [...g.lists, message.list] };
      });
      persist();
      ensureHymns(message.list.items.map((item) => item.n));
      return;
    }
    case "list-created": {
      const localId = conn.pendingSend[message.ref];
      if (localId) {
        delete conn.pendingSend[message.ref];
        rememberSent(localId, code, message.id);
      }
      const resolve = pendingCreates.get(message.ref);
      if (resolve) {
        pendingCreates.delete(message.ref);
        resolve(message.id);
      }
      return;
    }
    case "list-deleted":
      if (!group) return;
      setGroup(code, (g) => ({ lists: g.lists.filter((list) => list.id !== message.id) }));
      persist();
      return;
    case "live":
      if (!group) return;
      setGroup(code, { live: message.live });
      syncGroupLive(code);
      return;
    case "live-state":
      if (!group?.live) return;
      setGroup(code, (g) => ({ live: { ...g.live, state: message.state } }));
      syncGroupLive(code);
      return;
    case "live-ended":
      if (!group) return;
      setGroup(code, { live: null });
      syncGroupLive(code);
      return;
    case "live-signal": {
      if (!group?.live) return;
      setGroup(code, (g) => ({ live: { ...g.live, signal: message.signal } }));
      const live = liveStore.get();
      if (live?.group === code && live.role === "follower" && !isSinger()) receiveSignal(message.signal);
      return;
    }
    case "removed":
      removeGroupLocally(code, "El administrador te quitó del grupo.");
      return;
    case "left":
      removeGroupLocally(code, "Saliste del grupo.");
      return;
    case "group-deleted":
      removeGroupLocally(code, "El administrador eliminó el grupo.");
      return;
    case "error":
      if (message.message) showToast(message.message);
      return;
    default:
  }
}

// ---------- Crear, unirse, salir ----------

export async function createGroup(name, myName) {
  const groupName = name.trim();
  const me = myName.trim();
  if (!groupName || !me) throw new Error("Escribe el nombre del grupo y tu nombre.");
  const response = await fetch(`${SHARED_API}/groups`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: groupName, memberName: me, secret: settingsStore.get().secret })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "No se pudo crear el grupo. Revisa tu internet.");
  updateSettings({ myName: me });
  setGroup(data.code, { name: groupName, me: { role: "admin", name: me, owner: true } });
  persist();
  connectGroup(data.code);
  return data.code;
}

export async function joinGroup(rawCode, myName) {
  const code = rawCode.trim().toUpperCase();
  const me = myName.trim();
  if (!/^[A-Z0-9]{6}$/.test(code) || !me) throw new Error("Escribe el código de 6 letras y tu nombre.");
  if (getGroup(code)?.me) return code;
  if (groupsStore.get().groups.length >= MAX_LOCAL_GROUPS) throw new Error("Ya estás en muchos grupos. Sal de alguno primero.");
  const response = await fetch(`${SHARED_API}/groups/${code}`);
  if (response.status === 404) throw new Error("Ese código no existe. Revísalo con el administrador.");
  if (!response.ok) throw new Error("No se pudo conectar. Revisa tu internet.");
  const info = await response.json();
  updateSettings({ myName: me });
  setGroup(code, { name: info.name });
  connectGroup(code, { joinName: me });
  return code;
}

export const leaveGroup = (code) => groupSend(code, { type: "group:leave" });
export const deleteGroup = (code) => groupSend(code, { type: "group:delete" });
export const renameGroup = (code, name) => groupSend(code, { type: "group:rename", name });
export const renameMeInGroup = (code, name) => groupSend(code, { type: "member:rename", name });
export const setMemberRole = (code, memberId, role) => groupSend(code, { type: "member:role", memberId, role });
export const removeMember = (code, memberId) => groupSend(code, { type: "member:remove", memberId });

export function groupLink(code) {
  return `${PUBLIC_URL}g/${code}`;
}

// ---------- Listados del grupo ----------

function newRef() {
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// Crea un listado en el grupo y devuelve su id cuando el servidor lo confirma.
export function createGroupList(code, fields, items = []) {
  const ref = newRef();
  if (!groupSend(code, { type: "list:create", ref, list: { ...fields, items } })) return Promise.resolve(null);
  return new Promise((resolve) => {
    pendingCreates.set(ref, resolve);
    setTimeout(() => {
      if (pendingCreates.get(ref) === resolve) {
        pendingCreates.delete(ref);
        resolve(null);
      }
    }, 10000);
  });
}

export const updateGroupList = (code, id, fields) => groupSend(code, { type: "list:update", id, fields });
export const deleteGroupList = (code, id) => groupSend(code, { type: "list:delete", id });
export const addToGroupList = (code, id, n) => groupSend(code, { type: "list:add", id, n });
export const removeFromGroupList = (code, id, n) => groupSend(code, { type: "list:remove", id, n });
export const setGroupListKey = (code, id, n, shift) => groupSend(code, { type: "list:key", id, n, shift: Math.max(-11, Math.min(11, shift)) });
export const setGroupListNote = (code, id, n, text) => groupSend(code, { type: "list:note", id, n, text });

export function moveInGroupList(code, list, index, delta) {
  const order = list.items.map((item) => item.n);
  const target = index + delta;
  if (target < 0 || target >= order.length) return;
  [order[index], order[target]] = [order[target], order[index]];
  groupSend(code, { type: "list:order", id: list.id, order });
}

// Copia un listado personal al grupo. Si ya se había enviado (cantante), lo actualiza.
export function sendPersonalListToGroup(localListId, code) {
  const list = getList(localListId);
  const group = getGroup(code);
  if (!list || !group) return false;
  // "Mis alabanzas" se quedan fuera: los demás del grupo no las tienen.
  if (list.hymns.some((n) => n >= MINE_FIRST_NUMBER)) showToast("Tus alabanzas (★) no se envían al grupo: solo están en tu teléfono.");
  const items = list.hymns.filter((n) => n < MINE_FIRST_NUMBER).map((n) => {
    const item = { n };
    if (Number.isInteger(list.keys?.[n])) item.k = list.keys[n];
    if (list.notes?.[n]) item.o = list.notes[n];
    return item;
  });
  const sentId = list.sentTo?.[code];
  if (sentId && group.lists.some((entry) => entry.id === sentId)) {
    return groupSend(code, { type: "list:update", id: sentId, fields: { name: list.name, date: list.date || "" }, items });
  }
  const conn = conns.get(code);
  const ref = newRef();
  if (!groupSend(code, { type: "list:create", ref, list: { name: list.name, date: list.date || "", items } })) return false;
  if (conn) conn.pendingSend[ref] = localListId;
  return true;
}

// El listado del grupo con la forma que usa el visor.
export function groupViewerList(group, listId) {
  const list = group?.lists.find((entry) => entry.id === listId);
  if (!list) return null;
  return {
    id: list.id,
    name: list.name,
    hymns: list.items.map((item) => item.n),
    keys: Object.fromEntries(list.items.map((item) => [item.n, groupItemShift(item)])),
    notes: Object.fromEntries(list.items.filter((item) => item.o).map((item) => [item.n, item.o]))
  };
}

// ---------- En vivo ----------

function groupListeners(group) {
  const directorId = group.live?.directorId || group.me?.id;
  return (group.members || []).filter((member) => member.online && member.id !== directorId).length;
}

// Une al músico con lo que el director está mostrando (o termina, si el director salió).
function syncGroupLive(code) {
  const group = getGroup(code);
  if (!group || isSinger()) return;
  const live = group.live;
  const conn = conns.get(code);
  const session = liveStore.get();
  const mine = session?.group === code;

  if (!live) {
    if (mine) {
      const stoppedByMe = conn?.stopRequested;
      endLiveLocally(session.role === "director"
        ? (stoppedByMe ? "" : "Se cortó la dirección. Toca “Dirigir” para volver a dirigir.")
        : "El director terminó. Sigue a tu ritmo desde donde ibas.");
    }
    if (conn) {
      conn.directing = false;
      conn.stopRequested = false;
    }
    return;
  }

  if (live.directorId === group.me?.id) {
    // Solo dirige el teléfono que tocó "Dirigir".
    if (conn?.directing) {
      if (!mine || session.role !== "director") {
        liveStore.set({ group: code, groupName: group.name, role: "director", state: null, localKeys: {}, status: "online", listeners: groupListeners(group) });
        flushDirectorState();
      } else {
        liveStore.set({ ...session, status: "online", listeners: groupListeners(group) });
      }
    }
    return;
  }

  if (unfollowed[code] === live.startedAt) return;
  const sameUpdate = mine && session.state?.seq === live.state?.seq && session.state?.at === live.state?.at;
  liveStore.set({
    group: code,
    groupName: group.name,
    role: "follower",
    state: live.state || null,
    localKeys: sameUpdate ? session.localKeys : {},
    status: "online",
    listeners: groupListeners(group)
  });
  // Al conectarse tarde: mostrar la última señal si fue hace muy poco.
  const signal = live.signal;
  if (signal && Date.now() - Number(signal.at) < 10000 && (!signal.hymn || signal.hymn === live.state?.hymn)) receiveSignal(signal);
}

export function startDirecting(code) {
  const group = getGroup(code);
  if (!isAdminOf(group)) {
    showToast("Solo el administrador del grupo puede dirigir.");
    return false;
  }
  if (isSinger()) {
    showToast("En modo cantante no se puede dirigir.");
    return false;
  }
  const conn = conns.get(code);
  const session = liveStore.get();
  if (session?.group === code && session.role === "director") return true;
  if (!groupSend(code, { type: "live:start" })) return false;
  conn.directing = true;
  conn.stopRequested = false;
  if (session && session.group !== code) stopLive({ silent: true });
  showToast("Estás dirigiendo. Toca una parte de la letra para llevar a todos ahí.");
  return true;
}

export function stopLive({ silent = false } = {}) {
  const session = liveStore.get();
  if (!session) return;
  const conn = conns.get(session.group);
  if (session.role === "director") {
    if (conn) {
      conn.stopRequested = true;
      conn.directing = false;
    }
    groupSend(session.group, { type: "live:stop" }, { quiet: true });
  } else {
    // Deja de seguir solo esta vez: si el director vuelve a dirigir, se une otra vez.
    unfollowed[session.group] = getGroup(session.group)?.live?.startedAt || 0;
  }
  endLiveLocally(silent ? "" : session.role === "director" ? "Terminaste la dirección." : "Dejaste de seguir al director.");
}

// Volver a seguir al director después de "Salir".
export function followLive(code) {
  delete unfollowed[code];
  syncGroupLive(code);
}

export function isUnfollowed(group) {
  return Boolean(group?.live && unfollowed[group.code] === group.live.startedAt);
}

function endLiveLocally(message) {
  liveStore.set(null);
  signalStore.set(null);
  if (message) showToast(message);
}

// Lo que el director tiene abierto: lo manda a todos (con una pausa corta para no saturar).
let directorView = null;
let directorTimer = null;

export function setDirectorView(view) {
  directorView = view;
  clearTimeout(directorTimer);
  directorTimer = setTimeout(flushDirectorState, 120);
}

function flushDirectorState() {
  const session = liveStore.get();
  if (session?.role !== "director" || !directorView) return;
  groupSend(session.group, { type: "live:state", state: directorView }, { quiet: true });
}

export function sendSignal(signal) {
  const session = liveStore.get();
  if (session?.role !== "director") return;
  const payload = { ...signal, hymn: directorView?.hymn || null };
  if (!groupSend(session.group, { type: "live:signal", signal: payload })) return;
  signalStore.set({ signal: { ...payload, at: Date.now(), id: `own${Date.now()}` }, own: true });
}

function receiveSignal(signal) {
  if (!signal || signalStore.get()?.signal?.id === signal.id) return;
  signalStore.set({ signal, own: false });
}

// El músico cambia el tono solo para él mientras sigue al director.
export function setFollowerKey(number, shift) {
  const session = liveStore.get();
  if (!session) return;
  liveStore.set({ ...session, localKeys: { ...session.localKeys, [number]: Math.max(-11, Math.min(11, shift)) } });
}

// Lista "virtual" con la que se mueve el músico: la del director, con sus tonos.
export function liveViewerList(session) {
  const state = session?.state;
  if (!state) return null;
  const source = state.list?.hymns?.length ? state.list.hymns : [state.hymn].filter(Boolean);
  const keys = { ...(state.list?.keys || {}) };
  if (state.hymn) keys[state.hymn] = state.shift;
  Object.assign(keys, session.localKeys || {});
  return {
    id: "live",
    name: state.list?.name || "En vivo",
    hymns: source,
    keys,
    notes: state.hymn && state.note ? { [state.hymn]: state.note } : {}
  };
}

// ---------- Cambio de modo (músico ↔ cantante) ----------

export function reconnectForRole() {
  if (isSinger() && liveStore.get()) stopLive({ silent: true });
  groupsStore.get().groups.forEach((group) => {
    disconnectGroup(group.code);
    connectGroup(group.code);
  });
}

