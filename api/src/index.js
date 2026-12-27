// API del Himnario IBSI (Cloudflare Worker + D1).
//
// Aquí viven las alabanzas de la 215 en adelante. Las 1–214 son las originales y están en la app.
//
//   GET    /songs        → todas (público, lo leen todos los teléfonos)
//   GET    /auth         → comprueba la clave de administrador
//   POST   /songs        → publicar una nueva (toma el número siguiente)        (requiere clave)
//   PUT    /songs/:id    → corregir una                                          (requiere clave)
//   DELETE /songs/:id    → eliminarla por completo; las siguientes se recorren   (requiere clave)
//   PUT    /fixes/:n     → corregir una original (1–214) para todos             (requiere clave)
//   DELETE /fixes/:n     → quitar la corrección y volver a la original          (requiere clave)
//
//   POST   /live              → empezar el modo director: devuelve { code, token }
//   GET    /live/:code        → ¿existe la sesión? + estado actual
//   GET    /live/:code/ws     → WebSocket (con ?token= es el director; sin él, músico que sigue)
//   PUT    /categories/:id    → crear o cambiar una categoría de alabanzas      (requiere clave)
//   DELETE /categories/:id    → borrar una categoría                            (requiere clave)
//   POST   /groups            → crear un grupo: devuelve { code } (quien lo crea es el administrador)
//   GET    /groups/:code      → ¿existe el grupo? (nombre y número de miembros)
//   GET    /groups/:code/lists → los listados del grupo, para recibirlos con la app cerrada (clave del teléfono)
//   GET    /groups/:code/ws   → WebSocket del grupo (listados, historial y dirección en vivo)
//   POST   /lists             → guardar un listado para compartir: devuelve { code } (enlace corto)
//   GET    /lists/:code       → el listado compartido
//   POST   /suggestions       → mandar una alabanza al encargado para que la agregue al himnario
//   GET    /suggestions       → las alabanzas enviadas                         (requiere clave)
//   DELETE /suggestions/:id   → quitar una de la lista (ya se publicó o se descartó) (requiere clave)
//
// GET /songs también devuelve `fixes`: las correcciones de las originales.
//
// Cada alabanza tiene un `id` que nunca cambia y un `number` que se recorre al eliminar.
// La clave va en  Authorization: Bearer <clave>  y se guarda en el secreto ADMIN_PIN.

import { DurableObject } from "cloudflare:workers";

const MAX_CHO = 40000;
const LIVE_CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I/L para que no se confundan
const LIVE_TTL_MS = 12 * 60 * 60 * 1000; // una sesión sin movimiento se borra a las 12 horas

const MAX_TEXT = 100;

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, "") || "/";
      // Límite de intentos por conexión: evita que alguien adivine la clave o llene el servidor de basura.
      const limited = await overLimit(request, env, path);
      if (limited) return json({ error: "Demasiados intentos. Espera un minuto y vuelve a intentar." }, 429, cors);
      const songMatch = /^\/songs\/([A-Za-z0-9-]{8,64})$/.exec(path);
      const fixMatch = /^\/fixes\/(\d{1,4})$/.exec(path);
      const categoryMatch = /^\/categories\/([a-z0-9-]{2,40})$/.exec(path);
      if (categoryMatch) {
        if (!isAdmin(request, env)) return unauthorized(cors);
        if (request.method === "PUT") return saveCategory(categoryMatch[1], request, env, cors);
        if (request.method === "DELETE") return deleteCategory(categoryMatch[1], env, cors);
      }
      const liveMatch = /^\/live\/([A-Za-z0-9]{4,8})(\/ws)?$/.exec(path);

      if (request.method === "POST" && path === "/lists") return shareList(request, env, cors);
      const sharedListMatch = /^\/lists\/([A-Za-z0-9]{8})$/.exec(path);
      if (request.method === "GET" && sharedListMatch) return getSharedList(sharedListMatch[1], env, cors);
      if (request.method === "POST" && path === "/live") return createLive(env, cors);
      if (request.method === "POST" && path === "/groups") return createGroup(request, env, cors);
      const groupMatch = /^\/groups\/([A-Za-z0-9]{6})(\/ws|\/lists)?$/.exec(path);
      if (groupMatch) {
        const code = groupMatch[1].toUpperCase();
        const stub = env.GROUPS.get(env.GROUPS.idFromName(code));
        if (groupMatch[2] === "/lists") {
          if (request.method !== "GET") return json({ error: "No encontrado" }, 404, cors);
          const response = await stub.fetch("https://group/lists", {
            headers: { Authorization: request.headers.get("Authorization") || "" }
          });
          return json(await response.json(), response.status, cors);
        }
        if (groupMatch[2]) {
          if (request.headers.get("Upgrade") !== "websocket") return json({ error: "Se esperaba WebSocket" }, 426, cors);
          return stub.fetch(new Request("https://group/ws", request));
        }
        if (request.method === "GET") {
          const response = await stub.fetch("https://group/info");
          return json(await response.json(), response.status, cors);
        }
      }
      if (liveMatch) {
        const code = liveMatch[1].toUpperCase();
        const stub = env.LIVE.get(env.LIVE.idFromName(code));
        if (liveMatch[2]) {
          if (request.headers.get("Upgrade") !== "websocket") return json({ error: "Se esperaba WebSocket" }, 426, cors);
          return stub.fetch(new Request(`https://live/ws${url.search}`, request));
        }
        if (request.method === "GET") {
          const response = await stub.fetch("https://live/info");
          return json(await response.json(), response.status, cors);
        }
      }

      if (request.method === "GET" && path === "/songs") return listSongs(env, cors);

      // Alabanzas enviadas al encargado: cualquiera puede mandar una; solo el administrador las ve.
      if (request.method === "POST" && path === "/suggestions") return createSuggestion(request, env, cors);
      const suggestionMatch = /^\/suggestions\/([A-Za-z0-9-]{8,64})$/.exec(path);
      if (path === "/suggestions" || suggestionMatch) {
        if (!isAdmin(request, env)) return unauthorized(cors);
        if (request.method === "GET" && path === "/suggestions") return listSuggestions(env, cors);
        if (request.method === "DELETE" && suggestionMatch) return deleteSuggestion(suggestionMatch[1], env, cors);
      }
      if (request.method === "GET" && path === "/auth") {
        return isAdmin(request, env) ? json({ ok: true }, 200, cors) : unauthorized(cors);
      }

      if (path === "/songs" || songMatch) {
        if (!isAdmin(request, env)) return unauthorized(cors);
        if (request.method === "POST" && path === "/songs") return createSong(request, env, cors);
        if (request.method === "PUT" && songMatch) return updateSong(songMatch[1], request, env, cors);
        if (request.method === "DELETE" && songMatch) return deleteSong(songMatch[1], env, cors);
      }

      if (fixMatch) {
        if (!isAdmin(request, env)) return unauthorized(cors);
        const number = Number(fixMatch[1]);
        if (number < 1 || number >= Number(env.FIRST_NUMBER || 215)) {
          return json({ error: "Solo se pueden corregir las originales" }, 400, cors);
        }
        if (request.method === "PUT") return saveFix(number, request, env, cors);
        if (request.method === "DELETE") return deleteFix(number, env, cors);
      }

      return json({ error: "No encontrado" }, 404, cors);
    } catch (error) {
      console.error(error);
      return json({ error: "Error del servidor" }, 500, cors);
    }
  }
};

async function overLimit(request, env, path) {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  try {
    // Clave de administrador: pocos intentos por minuto.
    const touchesPin =
      path === "/auth" ||
      (request.method !== "GET" && /^\/(songs|fixes|categories)/.test(path)) ||
      (request.method !== "POST" && path.startsWith("/suggestions"));
    if (touchesPin && env.PIN_LIMIT) return !(await env.PIN_LIMIT.limit({ key: ip })).success;
    // Crear grupos, sesiones en vivo y enlaces de listados.
    if (request.method === "POST" && env.CREATE_LIMIT) return !(await env.CREATE_LIMIT.limit({ key: ip })).success;
  } catch {
    // Si el límite no está disponible, no se bloquea a nadie.
  }
  return false;
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim());
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function unauthorized(cors) {
  return json({ error: "Clave de administrador incorrecta" }, 401, cors);
}

function isAdmin(request, env) {
  const expected = String(env.ADMIN_PIN || "");
  const header = request.headers.get("Authorization") || "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

async function readSong(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return { error: "Datos no válidos" };
  }
  const title = String(body.title || "").trim().slice(0, MAX_TEXT);
  const artist = String(body.artist || "").trim().slice(0, MAX_TEXT);
  const key = String(body.key || "C").trim().slice(0, 4) || "C";
  const flats = body.flats ? 1 : 0;
  const cho = String(body.cho || "");
  if (!title) return { error: "Falta el título" };
  if (!cho.trim() || !/\[[^\]]+\]/.test(cho)) return { error: "Falta la letra con acordes" };
  if (cho.length > MAX_CHO) return { error: "La alabanza es demasiado larga" };
  return { song: { title, artist, key, flats, cho } };
}

const COLUMNS = "id, number, title, artist, key, flats, cho, updated_at";
const MAX_SUGGESTIONS = 300;

async function createSuggestion(request, env, cors) {
  const copy = request.clone();
  const { song, error } = await readSong(request);
  if (error) return json({ error }, 400, cors);
  const extra = await copy.json().catch(() => ({}));
  const fromName = String(extra.from || "").trim().slice(0, 40);
  const note = String(extra.note || "").trim().slice(0, 200);
  try {
    const waiting = await env.DB.prepare("SELECT COUNT(*) AS n FROM suggestions").first();
    if ((waiting?.n || 0) >= MAX_SUGGESTIONS) {
      return json({ error: "Hay muchas alabanzas esperando revisión. Intenta en unos días." }, 503, cors);
    }
    // La misma alabanza dos veces (mismo título y letra) no se guarda repetida.
    const same = await env.DB.prepare("SELECT id FROM suggestions WHERE title = ?1 AND cho = ?2").bind(song.title, song.cho).first();
    if (same) return json({ ok: true, id: same.id }, 200, cors);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO suggestions (id, title, artist, key, flats, cho, from_name, note, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
    ).bind(id, song.title, song.artist, song.key, song.flats, song.cho, fromName, note, Date.now()).run();
    return json({ ok: true, id }, 201, cors);
  } catch (e) {
    console.error(e);
    return json({ error: "No se pudo enviar. Intenta más tarde." }, 503, cors);
  }
}

async function listSuggestions(env, cors) {
  try {
    const { results } = await env.DB.prepare(
      "SELECT id, title, artist, key, flats, cho, from_name, note, created_at FROM suggestions ORDER BY created_at"
    ).all();
    return json({
      suggestions: results.map((row) => ({
        id: row.id,
        title: row.title,
        artist: row.artist,
        originalKey: row.key,
        preferFlats: Boolean(row.flats),
        cho: row.cho,
        from: row.from_name,
        note: row.note,
        created: row.created_at
      }))
    }, 200, cors);
  } catch {
    // La tabla todavía no existe (falta ejecutar suggestions.sql).
    return json({ suggestions: [] }, 200, cors);
  }
}

async function deleteSuggestion(id, env, cors) {
  await env.DB.prepare("DELETE FROM suggestions WHERE id = ?1").bind(id).run();
  return json({ ok: true }, 200, cors);
}

function toClient(row) {
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    artist: row.artist,
    originalKey: row.key,
    preferFlats: Boolean(row.flats),
    cho: row.cho,
    updatedAt: row.updated_at
  };
}

async function listSongs(env, cors) {
  const { results } = await env.DB.prepare(`SELECT ${COLUMNS} FROM songs ORDER BY number`).all();
  let fixes = [];
  try {
    const fixRows = await env.DB.prepare(
      "SELECT number, title, artist, key, flats, cho, updated_at FROM fixes ORDER BY number"
    ).all();
    fixes = fixRows.results.map(toClient);
  } catch (error) {
    // La tabla `fixes` todavía no existe (falta ejecutar fixes.sql): sin correcciones.
    if (!/no such table/i.test(String(error))) throw error;
  }
  let categories = [];
  try {
    const rows = await env.DB.prepare(
      "SELECT id, name, keywords, include_numbers, exclude_numbers, sort, updated_at FROM categories ORDER BY sort, name"
    ).all();
    categories = rows.results.map((row) => ({
      id: row.id,
      name: row.name,
      keywords: row.keywords,
      include: JSON.parse(row.include_numbers || "[]"),
      exclude: JSON.parse(row.exclude_numbers || "[]"),
      sort: row.sort,
      updatedAt: row.updated_at
    }));
  } catch (error) {
    // La tabla `categories` todavía no existe (falta ejecutar categories.sql).
    if (!/no such table/i.test(String(error))) throw error;
  }
  return json({ songs: results.map(toClient), fixes, categories, serverTime: Date.now() }, 200, cors);
}

function cleanNumberList(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 100000))].slice(0, 600);
}

async function saveCategory(id, request, env, cors) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Datos no válidos" }, 400, cors);
  }
  const name = String(body.name || "").trim().slice(0, 40);
  if (!name) return json({ error: "Falta el nombre de la categoría" }, 400, cors);
  const keywords = String(body.keywords || "").slice(0, 800);
  const include = cleanNumberList(body.include);
  const exclude = cleanNumberList(body.exclude);
  const sort = Number.isInteger(body.sort) ? body.sort : 0;
  await env.DB.prepare(
    `INSERT INTO categories (id, name, keywords, include_numbers, exclude_numbers, sort, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT(id) DO UPDATE SET name = ?2, keywords = ?3, include_numbers = ?4, exclude_numbers = ?5, sort = ?6, updated_at = ?7`
  ).bind(id, name, keywords, JSON.stringify(include), JSON.stringify(exclude), sort, Date.now()).run();
  return json({ category: { id, name, keywords, include, exclude, sort } }, 200, cors);
}

async function deleteCategory(id, env, cors) {
  await env.DB.prepare("DELETE FROM categories WHERE id = ?1").bind(id).run();
  return json({ ok: true }, 200, cors);
}

async function saveFix(number, request, env, cors) {
  const { song, error } = await readSong(request);
  if (error) return json({ error }, 400, cors);
  const row = await env.DB.prepare(
    `INSERT INTO fixes (number, title, artist, key, flats, cho, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT(number) DO UPDATE SET title = ?2, artist = ?3, key = ?4, flats = ?5, cho = ?6, updated_at = ?7
     RETURNING number, title, artist, key, flats, cho, updated_at`
  ).bind(number, song.title, song.artist, song.key, song.flats, song.cho, Date.now()).first();
  return json({ fix: toClient(row) }, 200, cors);
}

async function deleteFix(number, env, cors) {
  await env.DB.prepare("DELETE FROM fixes WHERE number = ?1").bind(number).run();
  return json({ ok: true }, 200, cors);
}

async function createSong(request, env, cors) {
  const { song, error } = await readSong(request);
  if (error) return json({ error }, 400, cors);

  const first = Number(env.FIRST_NUMBER || 215);
  const now = Date.now();
  const row = await env.DB.prepare(
    `INSERT INTO songs (id, number, title, artist, key, flats, cho, created_at, updated_at)
     VALUES (?1, (SELECT COALESCE(MAX(number) + 1, ?2) FROM songs), ?3, ?4, ?5, ?6, ?7, ?8, ?8)
     RETURNING ${COLUMNS}`
  ).bind(crypto.randomUUID(), first, song.title, song.artist, song.key, song.flats, song.cho, now).first();

  return json({ song: toClient(row) }, 201, cors);
}

async function updateSong(id, request, env, cors) {
  const { song, error } = await readSong(request);
  if (error) return json({ error }, 400, cors);

  const row = await env.DB.prepare(
    `UPDATE songs SET title = ?2, artist = ?3, key = ?4, flats = ?5, cho = ?6, updated_at = ?7
     WHERE id = ?1 RETURNING ${COLUMNS}`
  ).bind(id, song.title, song.artist, song.key, song.flats, song.cho, Date.now()).first();

  return row ? json({ song: toClient(row) }, 200, cors) : json({ error: "No existe" }, 404, cors);
}

async function deleteSong(id, env, cors) {
  const target = await env.DB.prepare("SELECT number FROM songs WHERE id = ?1").bind(id).first();
  if (!target) return json({ error: "No existe" }, 404, cors);

  // Borrar y recorrer en una sola transacción. Se pasa por números negativos para que
  // la columna única `number` nunca tenga dos iguales durante el cambio.
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM songs WHERE id = ?1").bind(id),
    env.DB.prepare("UPDATE songs SET number = -(number - 1), updated_at = ?2 WHERE number > ?1")
      .bind(target.number, now),
    env.DB.prepare("UPDATE songs SET number = -number WHERE number < 0")
  ]);

  return json({ ok: true, removedNumber: target.number }, 200, cors);
}

// ---------- Listados compartidos (enlace corto) ----------
// El mismo listado siempre da el mismo código (sale de su contenido), así no se repiten.

const MAX_SHARED_LIST = 8000;

function cleanSharedList(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== 1 || !Array.isArray(raw.h)) return null;
  const hymns = [...new Set(raw.h.map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 10000))].slice(0, 60);
  if (!hymns.length) return null;
  const list = { v: 1, n: cleanText(raw.n, 80).trim() || "Listado", h: hymns };
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw.d || ""))) list.d = String(raw.d);
  if (/^\d{2}:\d{2}$/.test(String(raw.t || ""))) list.t = String(raw.t);
  const keys = {};
  const notes = {};
  hymns.forEach((n) => {
    const key = Number(raw.k?.[n]);
    if (Number.isInteger(key) && key >= -11 && key <= 11 && key !== 0) keys[n] = key;
    const note = cleanText(raw.o?.[n], 200).trim();
    if (note) notes[n] = note;
  });
  if (Object.keys(keys).length) list.k = keys;
  if (Object.keys(notes).length) list.o = notes;
  const message = cleanText(raw.m, 300).trim();
  if (message) list.m = message;
  return list;
}

async function shareList(request, env, cors) {
  const body = await readJson(request);
  const list = cleanSharedList(body);
  if (!list) return json({ error: "Listado no válido" }, 400, cors);
  const data = JSON.stringify(list);
  if (data.length > MAX_SHARED_LIST) return json({ error: "El listado es demasiado grande" }, 400, cors);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data)));
  let code = "";
  for (let i = 0; i < 8; i += 1) code += LIVE_CODE_CHARS[digest[i] % LIVE_CODE_CHARS.length];
  await env.DB.prepare("INSERT OR IGNORE INTO shared_lists (code, data, created_at) VALUES (?1, ?2, ?3)")
    .bind(code, data, Date.now())
    .run();
  return json({ code }, 200, cors);
}

async function getSharedList(code, env, cors) {
  const row = await env.DB.prepare("SELECT data FROM shared_lists WHERE code = ?1").bind(code.toUpperCase()).first();
  if (!row) return json({ error: "Ese listado ya no existe" }, 404, cors);
  return json({ list: JSON.parse(row.data) }, 200, cors);
}

// ---------- Modo director ----------

function randomCode(length) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => LIVE_CODE_CHARS[byte % LIVE_CODE_CHARS.length]).join("");
}

async function createLive(env, cors) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = randomCode(4);
    const stub = env.LIVE.get(env.LIVE.idFromName(code));
    const response = await stub.fetch("https://live/create", { method: "POST" });
    if (response.status === 409) continue; // el código ya está en uso: probar otro
    const { token } = await response.json();
    return json({ code, token }, 201, cors);
  }
  return json({ error: "No se pudo crear la sesión, intenta de nuevo" }, 503, cors);
}

function cleanText(value, max) {
  return String(value ?? "").slice(0, max);
}

function cleanInt(value, min, max, fallback = 0) {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
}

// Solo se guarda lo que la app necesita para mostrar la misma alabanza en el mismo tono.
function cleanLiveState(raw, previousSeq) {
  const hymns = Array.isArray(raw?.list?.hymns)
    ? raw.list.hymns.map((n) => cleanInt(n, 1, 99999, 0)).filter(Boolean).slice(0, 60)
    : [];
  const keys = {};
  if (raw?.list?.keys && typeof raw.list.keys === "object") {
    for (const n of hymns) {
      if (raw.list.keys[n] !== undefined) keys[n] = cleanInt(raw.list.keys[n], -11, 11, 0);
    }
  }
  return {
    hymn: cleanInt(raw?.hymn, 0, 99999, 0) || null,
    shift: cleanInt(raw?.shift, -11, 11, 0),
    title: cleanText(raw?.title, 100),
    note: cleanText(raw?.note, 200),
    list: hymns.length ? { name: cleanText(raw.list.name, 80), hymns, keys } : null,
    listId: cleanText(raw?.listId, 40),
    seq: previousSeq + 1,
    at: Date.now()
  };
}

export class LiveRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Responde "ping" sin despertar al objeto: mantiene viva la conexión y no cuesta nada.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async meta() {
    const meta = await this.ctx.storage.get("meta");
    if (!meta || meta.ended || Date.now() - meta.touched > LIVE_TTL_MS) return null;
    return meta;
  }

  followers(except) {
    return this.ctx.getWebSockets("follower").filter((ws) => ws !== except);
  }

  sendAll(message, tag) {
    const text = JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets(tag)) {
      try { ws.send(text); } catch { /* conexión ya cerrada */ }
    }
  }

  announceCount(except) {
    this.sendAll({ type: "count", listeners: this.followers(except).length }, "director");
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/create") {
      if (await this.meta()) return new Response("en uso", { status: 409 });
      await this.ctx.storage.deleteAll();
      const tokenBytes = crypto.getRandomValues(new Uint8Array(18));
      const token = btoa(String.fromCharCode(...tokenBytes)).replace(/[+/=]/g, "");
      const now = Date.now();
      await this.ctx.storage.put("meta", { token, created: now, touched: now, ended: false });
      await this.ctx.storage.put("state", null);
      await this.ctx.storage.setAlarm(now + LIVE_TTL_MS);
      return Response.json({ token });
    }

    const meta = await this.meta();
    if (!meta) return Response.json({ error: "La sesión no existe o ya terminó" }, { status: 404 });
    const state = await this.ctx.storage.get("state");

    if (url.pathname === "/info") {
      return Response.json({ ok: true, state, listeners: this.followers().length });
    }

    if (url.pathname === "/ws") {
      const isDirector = url.searchParams.get("token") === meta.token;
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server, [isDirector ? "director" : "follower"]);
      server.send(JSON.stringify({
        type: "hello",
        role: isDirector ? "director" : "follower",
        state,
        listeners: this.followers().length
      }));
      if (!isDirector) this.announceCount();
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response("No encontrado", { status: 404 });
  }

  async webSocketMessage(ws, message) {
    if (!this.ctx.getTags(ws).includes("director")) return; // los músicos solo escuchan
    let data;
    try { data = JSON.parse(String(message)); } catch { return; }
    const meta = await this.meta();
    if (!meta) return;

    if (data.type === "state") {
      const previous = await this.ctx.storage.get("state");
      const state = cleanLiveState(data.state, previous?.seq || 0);
      meta.touched = Date.now();
      await this.ctx.storage.put({ state, meta });
      this.sendAll({ type: "state", state }, "follower");
      this.sendAll({ type: "ack", seq: state.seq }, "director");
    } else if (data.type === "end") {
      meta.ended = true;
      await this.ctx.storage.put("meta", meta);
      this.sendAll({ type: "ended" });
      for (const socket of this.ctx.getWebSockets()) {
        try { socket.close(1000, "Terminó"); } catch { /* ya cerrada */ }
      }
    }
  }

  async webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, "Adiós"); } catch { /* ya cerrada */ }
    if (this.ctx.getTags(ws).includes("follower")) this.announceCount(ws);
  }

  async webSocketError(ws) {
    if (this.ctx.getTags(ws).includes("follower")) this.announceCount(ws);
  }

  async alarm() {
    const meta = await this.ctx.storage.get("meta");
    if (meta && !meta.ended && Date.now() - meta.touched < LIVE_TTL_MS) {
      await this.ctx.storage.setAlarm(meta.touched + LIVE_TTL_MS);
      return;
    }
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.close(1000, "Sesión vencida"); } catch { /* ya cerrada */ }
    }
    await this.ctx.storage.deleteAll();
  }
}

// ---------- Grupos (listados compartidos, historial y dirección solo del administrador) ----------
//
// Cada grupo es un Durable Object con nombre = su código de 6 letras. Todos los teléfonos del grupo
// se conectan por WebSocket y se identifican con un secreto propio del teléfono (no hay cuentas).
// El servidor decide los permisos: todos pueden crear listados, agregar alabanzas, ordenar y cambiar el tono;
// quitar alabanzas, poner notas o borrar un listado, solo quien lo hizo o un administrador; dirigir, solo un administrador.

const GROUP_LIST_DAYS = 30;
const MAX_GROUP_MEMBERS = 60;
const MAX_GROUP_LISTS = 60;
const MAX_LIST_ITEMS = 40;
// Si el administrador principal no abre el grupo en este tiempo (por ejemplo, borró la app),
// el grupo pasa a otra persona: a un administrador al azar o, si no hay, a cualquiera al azar.
const OWNER_AWAY_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function memberIdFor(secret) {
  return (await sha256Hex(`ibsi-member:${secret}`)).slice(0, 24);
}

function validSecret(secret) {
  return typeof secret === "string" && /^[A-Za-z0-9_-]{20,80}$/.test(secret);
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

async function createGroup(request, env, cors) {
  const body = await readJson(request);
  const name = cleanText(body?.name, 60).trim();
  const memberName = cleanText(body?.memberName, 40).trim();
  if (!name || !memberName) return json({ error: "Falta el nombre del grupo o tu nombre" }, 400, cors);
  if (!validSecret(body?.secret)) return json({ error: "Datos no válidos" }, 400, cors);

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = randomCode(6);
    const stub = env.GROUPS.get(env.GROUPS.idFromName(code));
    const response = await stub.fetch("https://group/create", {
      method: "POST",
      body: JSON.stringify({ code, name, memberName, secret: body.secret })
    });
    if (response.status === 409) continue;
    return json({ code, name }, 201, cors);
  }
  return json({ error: "No se pudo crear el grupo, intenta de nuevo" }, 503, cors);
}

function cleanItems(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const items = [];
  for (const entry of raw) {
    const n = cleanInt(entry?.n, 1, 99999, 0);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    const item = { n };
    if (entry.k !== undefined && entry.k !== null) item.k = cleanInt(entry.k, -11, 11, 0);
    const note = cleanText(entry.o, 200).trim();
    if (note) item.o = note;
    items.push(item);
    if (items.length >= MAX_LIST_ITEMS) break;
  }
  return items;
}

function cleanListFields(raw) {
  const fields = {};
  if (raw?.name !== undefined) fields.name = cleanText(raw.name, 80).trim() || "Alabanzas";
  if (raw?.date !== undefined) fields.date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date)) ? String(raw.date) : "";
  if (raw?.time !== undefined) fields.time = /^\d{2}:\d{2}$/.test(String(raw.time)) ? String(raw.time) : "";
  if (raw?.note !== undefined) fields.note = cleanText(raw.note, 300);
  return fields;
}

export class GroupRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async load() {
    if (this.data) return this.data;
    const stored = await this.ctx.storage.get(["meta", "members", "lists", "live"]);
    this.data = {
      meta: stored.get("meta") || null,
      members: stored.get("members") || {},
      lists: stored.get("lists") || {},
      live: stored.get("live") || null
    };
    return this.data;
  }

  async save(...keys) {
    const entries = {};
    keys.forEach((key) => { entries[key] = this.data[key]; });
    await this.ctx.storage.put(entries);
  }

  sockets() {
    return this.ctx.getWebSockets().filter((ws) => ws.deserializeAttachment()?.id);
  }

  send(ws, message) {
    try { ws.send(JSON.stringify(message)); } catch { /* conexión cerrada */ }
  }

  broadcast(message, except) {
    const text = JSON.stringify(message);
    for (const ws of this.sockets()) {
      if (ws === except) continue;
      try { ws.send(text); } catch { /* conexión cerrada */ }
    }
  }

  // Cantantes (v3.22): cada cantante ve en el grupo solo los listados que él envió.
  canSee(att, list) {
    return !att?.singer || list.by === att.id;
  }

  broadcastList(list) {
    const text = JSON.stringify({ type: "list", list });
    for (const ws of this.sockets()) {
      if (!this.canSee(ws.deserializeAttachment(), list)) continue;
      try { ws.send(text); } catch { /* conexión cerrada */ }
    }
  }

  memberList(except) {
    const online = new Set(this.sockets().filter((ws) => ws !== except).map((ws) => ws.deserializeAttachment().id));
    return Object.entries(this.data.members)
      .map(([id, m]) => ({
        id, name: m.name, role: m.role, kind: m.kind === "cantante" ? "cantante" : "musico", owner: id === this.data.meta.adminId, joined: m.joined, online: online.has(id)
      }))
      .sort((a, b) => (b.owner - a.owner) || (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "admin" ? -1 : 1));
  }

  liveForClient() {
    const live = this.data.live;
    return live
      ? { startedAt: live.startedAt, directorId: live.directorId, state: live.state || null, signal: live.signal || null }
      : null;
  }

  snapshot(memberId, att) {
    const { meta, members, lists } = this.data;
    return {
      type: "snapshot",
      group: { code: meta.code, name: meta.name },
      me: {
        id: memberId, role: members[memberId].role, name: members[memberId].name, owner: memberId === meta.adminId,
        ownerNotice: memberId === meta.adminId && meta.ownerNotice === memberId
      },
      members: this.memberList(),
      lists: Object.values(lists).filter((list) => this.canSee(att, list)),
      live: this.liveForClient()
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const data = await this.load();

    if (url.pathname === "/create") {
      if (data.meta) return new Response("en uso", { status: 409 });
      const body = await request.json();
      const now = Date.now();
      const adminId = await memberIdFor(body.secret);
      this.data = {
        meta: { code: body.code, name: body.name, created: now, adminId },
        members: { [adminId]: { name: body.memberName, role: "admin", joined: now } },
        lists: {},
        live: null
      };
      await this.save("meta", "members", "lists", "live");
      await this.ctx.storage.setAlarm(now + DAY_MS);
      return Response.json({ ok: true });
    }

    if (!data.meta) return Response.json({ error: "Ese grupo no existe" }, { status: 404 });

    if (url.pathname === "/info") {
      return Response.json({ ok: true, name: data.meta.name, members: Object.keys(data.members).length });
    }

    // Lo que pide el teléfono con la app cerrada. Solo lee: no cuenta como haber abierto el grupo.
    if (url.pathname === "/lists") {
      const secret = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      const id = validSecret(secret) ? await memberIdFor(secret) : "";
      const member = data.members[id];
      if (!member) return Response.json({ error: "No eres parte de este grupo" }, { status: 403 });
      const viewer = { id, singer: member.kind === "cantante" };
      return Response.json({
        name: data.meta.name,
        lists: Object.values(data.lists).filter((list) => this.canSee(viewer, list))
      });
    }

    if (url.pathname === "/ws") {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response("No encontrado", { status: 404 });
  }

  async webSocketMessage(ws, message) {
    let msg;
    try { msg = JSON.parse(String(message)); } catch { return; }
    const data = await this.load();
    if (!data.meta) {
      ws.close(4004, "El grupo no existe");
      return;
    }

    if (msg.type === "auth") {
      if (!validSecret(msg.secret)) {
        this.send(ws, { type: "error", code: "auth", message: "No se pudo entrar al grupo." });
        return;
      }
      const id = await memberIdFor(msg.secret);
      let member = data.members[id];
      if (!member) {
        const name = cleanText(msg.name, 40).trim();
        if (!name) {
          ws.close(4003, "No eres parte de este grupo");
          return;
        }
        if (Object.keys(data.members).length >= MAX_GROUP_MEMBERS) {
          this.send(ws, { type: "error", code: "full", message: "El grupo ya está lleno." });
          return;
        }
        member = data.members[id] = { name, role: "member", joined: Date.now() };
        await this.save("members");
      }
      // Cada vez que entra dice si está como músico o como cantante (lo puede cambiar cada día).
      member.kind = msg.mode === "cantante" ? "cantante" : "musico";
      member.seen = Date.now(); // para saber si el administrador principal sigue usando la app
      await this.save("members");
      const attachment = { id, director: false, singer: member.kind === "cantante" };
      ws.serializeAttachment(attachment);
      this.send(ws, this.snapshot(id, attachment));
      this.broadcast({ type: "members", members: this.memberList() }, ws);
      return;
    }

    const att = ws.deserializeAttachment();
    const me = att?.id ? data.members[att.id] : null;
    if (!me) {
      ws.close(4003, "No eres parte de este grupo");
      return;
    }
    const isAdmin = me.role === "admin";
    const isOwner = att.id === data.meta.adminId; // el administrador principal (al inicio, quien creó el grupo)
    const deny = () => this.send(ws, { type: "error", code: "forbidden", message: "Solo el administrador del grupo puede hacer eso." });
    const found = msg.id ? data.lists[msg.id] : null;
    // Un cantante solo puede tocar sus propios listados.
    const list = found && this.canSee(att, found) ? found : null;
    const ownList = Boolean(list && list.by === att.id);
    const canManage = isAdmin || ownList; // quitar, notas, renombrar, borrar
    const saveList = async (target) => {
      target.updated = Date.now();
      await this.save("lists");
      this.broadcastList(target);
    };

    switch (msg.type) {
      case "list:create": {
        // Cualquiera del grupo puede crear listados; queda guardado quién lo hizo (byName).
        if (Object.keys(data.lists).length >= MAX_GROUP_LISTS) {
          this.send(ws, { type: "error", code: "limit", message: "El grupo ya tiene muchos listados. Borra alguno." });
          return;
        }
        const now = Date.now();
        const created = {
          id: crypto.randomUUID().replace(/-/g, "").slice(0, 12),
          name: "Alabanzas", date: "", time: "", note: "",
          ...cleanListFields(msg.list),
          items: cleanItems(msg.list?.items),
          created: now,
          by: att.id,
          byName: me.name,
          singer: Boolean(att.singer)
        };
        data.lists[created.id] = created;
        await saveList(created);
        this.send(ws, { type: "list-created", id: created.id, ref: cleanText(msg.ref, 40) });
        return;
      }
      case "list:update":
        if (!list) return;
        if (!canManage) return deny();
        Object.assign(list, cleanListFields(msg.fields));
        // El cantante puede volver a enviar su listado con otras alabanzas.
        if (Array.isArray(msg.items) && ownList) {
          const keys = new Map(list.items.map((item) => [item.n, item]));
          list.items = cleanItems(msg.items).map((item) => ({ ...keys.get(item.n), ...item, k: keys.get(item.n)?.k ?? item.k }));
          list.items.forEach((item) => { if (item.k === undefined) delete item.k; });
        }
        return saveList(list);
      case "list:delete":
        if (!list) return;
        if (!canManage) return deny();
        delete data.lists[msg.id];
        await this.save("lists");
        this.broadcast({ type: "list-deleted", id: msg.id });
        return;
      case "list:add": {
        // Cualquiera del grupo puede agregar; solo el administrador quita.
        const n = cleanInt(msg.n, 1, 99999, 0);
        if (!list || !n || list.items.some((item) => item.n === n)) return;
        if (list.items.length >= MAX_LIST_ITEMS) return;
        list.items.push({ n });
        return saveList(list);
      }
      case "list:remove":
        if (!list) return;
        if (!canManage) return deny();
        list.items = list.items.filter((item) => item.n !== Number(msg.n));
        return saveList(list);
      case "list:note": {
        if (!canManage) return deny();
        const item = list?.items.find((entry) => entry.n === Number(msg.n));
        if (!item) return;
        const note = cleanText(msg.text, 200).trim();
        if (note) item.o = note;
        else delete item.o;
        return saveList(list);
      }
      case "list:order": {
        // Cualquiera del grupo puede ordenar, pero solo con las mismas alabanzas.
        if (!list || !Array.isArray(msg.order)) return;
        const order = msg.order.map(Number);
        const current = list.items.map((item) => item.n);
        if (order.length !== current.length || [...order].sort().join() !== [...current].sort().join()) return;
        const byNumber = new Map(list.items.map((item) => [item.n, item]));
        list.items = order.map((n) => byNumber.get(n));
        return saveList(list);
      }
      case "list:key": {
        const item = list?.items.find((entry) => entry.n === Number(msg.n));
        if (!item) return;
        item.k = cleanInt(msg.shift, -11, 11, 0);
        return saveList(list);
      }
      case "live:start":
        if (!isAdmin || att.singer) return deny();
        // Solo un teléfono dirige: el que tocó "Dirigir".
        for (const socket of this.sockets()) {
          const other = socket.deserializeAttachment();
          if (other.director) socket.serializeAttachment({ ...other, director: false });
        }
        ws.serializeAttachment({ ...att, director: true });
        data.live = { directorId: att.id, startedAt: Date.now(), state: null };
        await this.save("live");
        this.broadcast({ type: "live", live: this.liveForClient() });
        return;
      case "live:state": {
        if (!att.director || !data.live) return;
        const state = cleanLiveState(msg.state, data.live.state?.seq || 0);
        state.listId = cleanText(msg.state?.listId, 40);
        data.live.state = state;
        await this.save("live");
        this.broadcast({ type: "live-state", state }, ws);
        return;
      }
      case "live:signal": {
        // Señal del director ("Coro", "Última vez", "Ir a: Estrofa 2"...). Se pasa a todos al instante.
        if (!att.director || !data.live) return;
        const raw = msg.signal || {};
        const kinds = ["part", "play", "alert", "text", "section"];
        const signal = {
          id: crypto.randomUUID().slice(0, 8),
          kind: kinds.includes(raw.kind) ? raw.kind : "text",
          label: cleanText(raw.label, 60).trim(),
          hymn: cleanInt(raw.hymn, 0, 99999, 0) || null,
          section: Number.isInteger(raw.section) && raw.section >= 0 && raw.section < 300 ? raw.section : null,
          at: Date.now()
        };
        if (!signal.label) return;
        data.live.signal = signal;
        await this.save("live");
        this.broadcast({ type: "live-signal", signal }, ws);
        return;
      }
      case "live:stop":
        if (!att.director) return;
        return this.endLive(); // también se avisa al que dirigía (antes se quedaba "en vivo")
      case "member:role": {
        // Solo el administrador principal pone o quita administradores (pueden serlo todos).
        if (!isOwner) return this.send(ws, { type: "error", code: "forbidden", message: "Solo el administrador principal puede cambiar los administradores." });
        const targetId = String(msg.memberId || "");
        const target = data.members[targetId];
        if (!target || targetId === data.meta.adminId) return;
        const role = msg.role === "admin" ? "admin" : "member";
        target.role = role;
        await this.save("members");
        if (role === "member" && data.live?.directorId === targetId) await this.endLive();
        this.broadcast({ type: "members", members: this.memberList() });
        return;
      }
      case "member:remove": {
        // Solo el administrador principal quita personas del grupo.
        if (!isOwner) return this.send(ws, { type: "error", code: "forbidden", message: "Solo el administrador principal puede quitar a alguien del grupo." });
        const targetId = String(msg.memberId || "");
        if (!data.members[targetId] || targetId === att.id || targetId === data.meta.adminId) return;
        delete data.members[targetId];
        await this.save("members");
        for (const socket of this.sockets()) {
          if (socket.deserializeAttachment().id === targetId) {
            this.send(socket, { type: "removed" });
            try { socket.close(4003, "Te quitaron del grupo"); } catch { /* ya cerrada */ }
          }
        }
        this.broadcast({ type: "members", members: this.memberList() });
        return;
      }
      case "member:rename": {
        const name = cleanText(msg.name, 40).trim();
        if (!name) return;
        me.name = name;
        await this.save("members");
        this.broadcast({ type: "members", members: this.memberList() });
        return;
      }
      case "group:rename": {
        if (!isAdmin) return deny();
        const name = cleanText(msg.name, 60).trim();
        if (!name) return;
        data.meta.name = name;
        await this.save("meta");
        this.broadcast({ type: "group", group: { code: data.meta.code, name } });
        return;
      }
      case "group:leave": {
        if (isOwner) {
          if (Object.keys(data.members).length < 2) {
            this.send(ws, { type: "error", code: "forbidden", message: "Eres la única persona del grupo: mejor elimínalo." });
            return;
          }
          // El grupo no se borra: pasa a otra persona.
          await this.transferOwnership(att.id);
        }
        delete data.members[att.id];
        await this.save("members");
        this.send(ws, { type: "left" });
        try { ws.close(1000, "Saliste del grupo"); } catch { /* ya cerrada */ }
        this.broadcast({ type: "members", members: this.memberList(ws) }, ws);
        return;
      }
      case "owner:seen":
        // El nuevo administrador principal ya vio el aviso.
        if (isOwner && data.meta.ownerNotice) {
          delete data.meta.ownerNotice;
          await this.save("meta");
        }
        return;
      case "group:delete":
        if (!isOwner) return this.send(ws, { type: "error", code: "forbidden", message: "Solo el administrador principal puede eliminar el grupo." });
        this.broadcast({ type: "group-deleted" });
        for (const socket of this.ctx.getWebSockets()) {
          try { socket.close(4004, "Grupo eliminado"); } catch { /* ya cerrada */ }
        }
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
        this.data = null;
        return;
      default:
    }
  }

  // Pasa el grupo a otra persona: a un administrador al azar; si no hay, a cualquiera al azar.
  // Se prefiere a quien ha abierto el grupo hace poco. Esa persona verá un aviso al entrar.
  async transferOwnership(oldId) {
    const data = this.data;
    const now = Date.now();
    const others = Object.entries(data.members).filter(([id]) => id !== oldId);
    if (!others.length) return null;
    const active = ([, m]) => (m.seen || m.joined || 0) > now - OWNER_AWAY_DAYS * DAY_MS;
    const admins = others.filter(([, m]) => m.role === "admin");
    const pool = [admins.filter(active), others.filter(active), admins, others].find((group) => group.length);
    const [newId, newOwner] = pool[Math.floor(Math.random() * pool.length)];
    newOwner.role = "admin";
    if (data.members[oldId]) data.members[oldId].role = "member";
    data.meta.adminId = newId;
    data.meta.ownerNotice = newId;
    await this.save("meta", "members");
    // Si está conectado ahora mismo, recibe todo de nuevo (con el aviso) y los demás ven el cambio.
    for (const socket of this.sockets()) {
      const att = socket.deserializeAttachment();
      if (att.id === newId) this.send(socket, this.snapshot(newId, att));
    }
    this.broadcast({ type: "members", members: this.memberList() });
    return newId;
  }

  async endLive(exceptSocket) {
    if (!this.data.live) return;
    this.data.live = null;
    await this.save("live");
    for (const socket of this.sockets()) {
      const att = socket.deserializeAttachment();
      if (att.director) socket.serializeAttachment({ ...att, director: false });
    }
    this.broadcast({ type: "live-ended" }, exceptSocket);
  }

  async webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, "Adiós"); } catch { /* ya cerrada */ }
    await this.afterSocketGone(ws);
  }

  async webSocketError(ws) {
    await this.afterSocketGone(ws);
  }

  async afterSocketGone(ws) {
    const data = await this.load();
    if (!data?.meta) return;
    const att = ws.deserializeAttachment();
    // Si el director se va (cierra la app, recarga o pierde internet), la dirección termina.
    if (att?.director && data.live) await this.endLive(ws);
    if (att?.id) this.broadcast({ type: "members", members: this.memberList(ws) }, ws);
  }

  async alarm() {
    const data = await this.load();
    if (!data.meta) return;
    // Si el administrador principal ya no abre el grupo (por ejemplo, borró la app), pasa a otra persona.
    const owner = data.members[data.meta.adminId];
    if (owner && !owner.seen) {
      owner.seen = Date.now(); // grupos de antes: se empieza a contar desde hoy
      await this.save("members");
    } else if (owner && owner.seen < Date.now() - OWNER_AWAY_DAYS * DAY_MS) {
      await this.transferOwnership(data.meta.adminId);
    }
    // Los listados se guardan un mes después de su fecha (o de su último cambio si no tienen fecha).
    const now = Date.now();
    const cutoff = new Date(now - GROUP_LIST_DAYS * DAY_MS).toISOString().slice(0, 10);
    const removed = [];
    for (const [id, list] of Object.entries(data.lists)) {
      const old = list.date ? list.date < cutoff : (list.updated || list.created || 0) < now - GROUP_LIST_DAYS * DAY_MS;
      if (old) {
        delete data.lists[id];
        removed.push(id);
      }
    }
    if (removed.length) {
      await this.save("lists");
      removed.forEach((id) => this.broadcast({ type: "list-deleted", id }));
    }
    await this.ctx.storage.setAlarm(now + DAY_MS);
  }
}
