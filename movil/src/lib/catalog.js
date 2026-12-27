// Catálogo de alabanzas: las del himnario vienen dentro de la app (funcionan sin internet)
// y las publicadas por los administradores se bajan del mismo servidor que usa la versión web.
import baseHymns from "../data/hymns.json";
import baseTexts from "../data/alabanzas.json";
import { createStore, readJson, useStore, writeJson } from "./store";

// Para pruebas en la computadora se puede usar la API local: EXPO_PUBLIC_API_URL=http://127.0.0.1:8787
export const SHARED_API = process.env.EXPO_PUBLIC_API_URL || "https://himnario-ibsi-api.hiptank-news.workers.dev";
export const PUBLIC_URL = "https://himnario-ibsi.hiptank-news.workers.dev/";
const CACHE_KEY = "ibsi-shared-songs-cache-v2";

// Categorías sugeridas (las mismas de la web) mientras nadie guarde otras en el servidor.
const DEFAULT_CATEGORIES = [
  { id: "santa-cena", name: "Santa Cena", keywords: "santa cena, cena, sangre, pan, copa, cordero, calvario, crucific*, memoria, partido" },
  { id: "adoracion", name: "Adoración", keywords: "ador*, santo, digno, majestad, exalt*, postr*, rendid*, te alabo" },
  { id: "jubilo", name: "Júbilo y celebración", keywords: "alegr*, gozo*, jubilo, cantad, celebr*, aplau*, danz*, aleluya, regocij*, fiesta" },
  { id: "gratitud", name: "Gratitud", keywords: "gracias, agradec*, gratitud, bondad, fidelidad, fiel" },
  { id: "espiritu-santo", name: "Espíritu Santo", keywords: "espiritu santo, espiritu, consolador, uncion, fuego, derrama*, lluvia" },
  { id: "salvacion", name: "Salvación e invitación", keywords: "salva*, perdon*, pecad*, redenc*, redentor, rescat*, ven a cristo, ven a jesus" },
  { id: "fe-confianza", name: "Fe y confianza", keywords: "fe, confi*, refugio, roca, fortaleza, escudo, no temere, pastor, ampar*" },
  { id: "resurreccion", name: "Resurrección", keywords: "resucit*, resurreccion, tumba, sepulcro, vencio, victoria" },
  { id: "cielo", name: "Cielo y segunda venida", keywords: "vendra, venida, cielo*, nubes, trompeta, mansion*, eternidad, cristo viene, viene pronto" },
  { id: "navidad", name: "Navidad", keywords: "navidad, belen, pesebre, nacio, pastores, magos, estrella, noche de paz, emanuel" },
  { id: "misiones", name: "Misiones y servicio", keywords: "mies, misiones, predicad*, evangelio, naciones, envia*, testigo*, sirv*" }
].map((category, index) => ({ ...category, include: [], exclude: [], sort: index }));

const emptyShared = { songs: [], fixes: [], categories: [] };
// Mis alabanzas (guardadas en este teléfono). Va antes del catálogo porque build() la usa.
let mineHymns = [];
export const catalogStore = createStore(build(emptyShared));
let shared = emptyShared;
let started = false;
let cacheLoaded = false;

function cleanSong(s) {
  return {
    ...(s.id ? { id: String(s.id) } : {}),
    number: Number(s.number),
    title: String(s.title || ""),
    artist: String(s.artist || ""),
    originalKey: String(s.originalKey || "C"),
    preferFlats: Boolean(s.preferFlats),
    cho: String(s.cho || "")
  };
}

function cleanCategory(raw) {
  const numbers = (value) => (Array.isArray(value) ? [...new Set(value.map(Number).filter(Number.isInteger))] : []);
  return {
    id: String(raw?.id || ""),
    name: String(raw?.name || "Categoría").slice(0, 40),
    keywords: String(raw?.keywords || "").slice(0, 800),
    include: numbers(raw?.include),
    exclude: numbers(raw?.exclude),
    sort: Number(raw?.sort) || 0
  };
}

export function normalize(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

// Título y letra sin acordes, para buscar. Los acordes van dentro de las palabras
// ("TRIBUT[A]DLE"): se quitan sin dejar espacio.
function searchTextFor(hymn) {
  const lyrics = String(hymn.cho || "").replace(/\[[^\]]*\]/g, "").replace(/\{[^}]*\}/g, " ");
  return ` ${normalize(`${hymn.title}\n${lyrics}`).replace(/[^a-z0-9]+/g, " ").trim()} `;
}

function parseKeywords(value) {
  return String(value || "")
    .split(/[,;\n]+/)
    .map((part) => {
      const prefix = part.trim().endsWith("*");
      const term = normalize(part).replace(/[^a-z0-9]+/g, " ").trim();
      return term ? { term, prefix } : null;
    })
    .filter(Boolean);
}

function build({ songs, fixes, categories }) {
  const fixByNumber = new Map(fixes.map((fix) => [fix.number, fix]));
  const list = baseHymns.map((hymn) => {
    const fix = fixByNumber.get(hymn.number);
    if (fix) return { ...hymn, ...fix, fixed: true };
    return { ...hymn, artist: hymn.artist || "", cho: baseTexts[String(hymn.number)] || "" };
  });
  songs.forEach((song) => list.push({ ...song, shared: true }));
  mineHymns.forEach((song) => list.push({ ...song, mine: true }));
  list.sort((a, b) => a.number - b.number);
  const hymns = list.map((hymn) => ({ ...hymn, searchText: searchTextFor(hymn) }));
  const byNumber = new Map(hymns.map((hymn) => [hymn.number, hymn]));

  const source = categories.length ? categories : DEFAULT_CATEGORIES;
  const cats = [...source]
    .sort((a, b) => a.sort - b.sort)
    .map((category) => {
      const keywords = parseKeywords(category.keywords);
      const include = new Set(category.include);
      const exclude = new Set(category.exclude);
      const numbers = new Set();
      hymns.forEach((hymn) => {
        if (exclude.has(hymn.number)) return;
        const byKeyword = keywords.length &&
          keywords.some(({ term, prefix }) => hymn.searchText.includes(prefix ? ` ${term}` : ` ${term} `));
        if (include.has(hymn.number) || byKeyword) numbers.add(hymn.number);
      });
      return { id: category.id, name: category.name, numbers };
    })
    .filter((category) => category.numbers.size);

  return { hymns, byNumber, categories: cats };
}

function publish(next) {
  shared = next;
  catalogStore.set(build(shared));
}

// Mis alabanzas (las guardadas en este teléfono) entran al catálogo como las demás.
export function setMineHymns(list) {
  mineHymns = list;
  catalogStore.set(build(shared));
}

export async function startCatalog() {
  if (started) return;
  started = true;
  await loadCachedSongs();
  refreshShared();
}

async function loadCachedSongs() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  const cached = await readJson(CACHE_KEY, null);
  if (cached?.songs) publish({ ...emptyShared, ...cached });
}

// Baja las alabanzas publicadas si un listado trae alguna que este teléfono no tiene,
// para que también se pueda abrir sin internet. Cada número se pide una sola vez.
const askedNumbers = new Set();

export async function ensureHymns(numbers) {
  await loadCachedSongs();
  const missing = numbers.filter((n) => !hymnByNumber(n) && !askedNumbers.has(n));
  if (!missing.length) return;
  if (await refreshShared()) missing.forEach((n) => askedNumbers.add(n));
}

export async function refreshShared() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${SHARED_API}/songs`, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const next = {
      songs: (Array.isArray(data.songs) ? data.songs : []).map(cleanSong).filter((s) => s.number && s.cho),
      fixes: (Array.isArray(data.fixes) ? data.fixes : []).map(cleanSong).filter((s) => s.number && s.cho),
      categories: (Array.isArray(data.categories) ? data.categories : []).map(cleanCategory).filter((c) => c.id)
    };
    if (JSON.stringify(next) !== JSON.stringify(shared)) {
      publish(next);
      await writeJson(CACHE_KEY, next);
    }
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function useCatalog() {
  return useStore(catalogStore);
}

export function hymnByNumber(number) {
  return catalogStore.get().byNumber.get(Number(number)) || null;
}

// Búsqueda por número, título o letra (igual que la versión web).
export function searchHymns(list, rawQuery) {
  const query = normalize(rawQuery.trim());
  if (!query) return { results: list, snippets: new Map() };
  const words = query.replace(/[^a-z0-9]+/g, " ").trim();
  const byTitle = [];
  const byLyrics = [];
  const snippets = new Map();
  for (const hymn of list) {
    if (String(hymn.number).startsWith(query) || normalize(hymn.title).includes(query)) {
      byTitle.push(hymn);
    } else if (words.length >= 3 && hymn.searchText.includes(words)) {
      byLyrics.push(hymn);
      snippets.set(hymn.number, lyricLineFor(hymn, words));
    }
  }
  return { results: [...byTitle, ...byLyrics], snippets };
}

function lyricLineFor(hymn, words) {
  for (const raw of String(hymn.cho || "").split("\n")) {
    const line = raw.replace(/\[[^\]]*\]/g, "").replace(/\{[^}]*\}/g, "").replace(/\/\//g, "").replace(/\s+/g, " ").trim();
    if (line && normalize(line).replace(/[^a-z0-9]+/g, " ").includes(words)) return line.slice(0, 90);
  }
  return "";
}
