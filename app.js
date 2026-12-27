const MAX_LISTS = 40;
const APP_VERSION = "3.29";
const CUSTOM_HYMN_START = 1001;
// Las 1–214 son las originales: no se pueden eliminar. De la 215 en adelante viven en
// Cloudflare y solo un administrador las elimina (por completo, y las siguientes se recorren).
// Dirección oficial del himnario (Cloudflare). La de GitHub Pages queda solo para avisar de la mudanza.
const PUBLIC_URL = "https://himnario-ibsi.hiptank-news.workers.dev/";
const OLD_HOSTS = ["dav04perezhip.github.io"];
// Servicio en Cloudflare donde se guardan las alabanzas publicadas para todos (carpeta api/).
// Para pruebas en la computadora: http://localhost:8000/?api-local usa la API local (wrangler dev).
const SHARED_API = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) &&
  new URLSearchParams(window.location.search).has("api-local")
  ? "http://127.0.0.1:8787"
  : "https://himnario-ibsi-api.hiptank-news.workers.dev";
const SHARED_FIRST_NUMBER = 215;
// Modo Consejos: por ahora solo se prueba en estas alabanzas.
const TIPS_TEST_NUMBERS = [221];
const ORIGINAL_LAST_NUMBER = 214;
const FONT_SCALE_MIN = 0.6;
const FONT_SCALE_MAX = 2.5;

const STORAGE_KEYS = {
  legacySetlist: "ibsi-setlist-v1",
  legacySetlistName: "ibsi-setlist-name-v1",
  savedLists: "ibsi-saved-lists-v2",
  activeListId: "ibsi-active-list-id-v2",
  transposeMap: "ibsi-transpose-v1",
  emptyDefaultCleaned: "ibsi-empty-default-cleaned-v2-2",
  customHymns: "ibsi-custom-hymns-v1",
  hiddenHymns: "ibsi-hidden-hymns-v1",
  sharedSongs: "ibsi-shared-songs-cache-v1",
  originalFixes: "ibsi-original-fixes-cache-v1",
  adminPin: "ibsi-admin-pin-v1",
  viewMode: "ibsi-view-mode-v1",
  fontScale: "ibsi-font-scale-v1",
  pinchHint: "ibsi-pinch-hint-v1",
  tips: "ibsi-tips-v1",
  theme: "ibsi-theme-v1",
  live: "ibsi-live-v1",
  groups: "ibsi-groups-v1",
  device: "ibsi-device-v1",
  myName: "ibsi-my-name-v1",
  categories: "ibsi-categories-cache-v1",
  signalVibrate: "ibsi-signal-vibrate-v1",
  keepAwake: "ibsi-keep-awake-v1",
  role: "ibsi-role-v1"
};

const SHARP_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NOTES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const NOTE_INDEX = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4,
  F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8,
  A: 9, "A#": 10, Bb: 10, B: 11
};

let hymns = [];
let catalogFilter = "all";
let originalHymns = [];
let hymnLayouts = null;
let hymnLayoutsPromise = null;
let hymnTexts = {};
let customHymns = loadCustomHymns();
let hiddenHymns = loadHiddenHymns();
let sharedSongs = loadSharedSongsCache();
let originalFixes = loadOriginalFixesCache();
let sharedSongsFromServer = false;
let viewMode = readSetting(STORAGE_KEYS.viewMode, "texto");
let fontScale = Number(readSetting(STORAGE_KEYS.fontScale, "1")) || 1;
let importerState = { editingNumber: null, editingId: null, editingKind: null, previewShift: 0 };
let savedLists = loadSavedLists();
let activeListId = loadActiveListId(savedLists);
let transposeMap = loadTransposeMap();
let currentHymn = null;
let viewerContext = { source: "catalog", listId: null };
let sharedList = null;
let reopenSharedModalAfterViewer = false;
let swipeStart = null;
let deferredInstallPrompt = null;
let waitingServiceWorker = null;

const elements = {
  hymnGrid: document.querySelector("#hymnGrid"),
  searchInput: document.querySelector("#searchInput"),
  emptySearch: document.querySelector("#emptySearch"),
  tabs: [...document.querySelectorAll(".tab")],
  homeView: document.querySelector("#homeView"),
  homeDate: document.querySelector("#homeDate"),
  homeTitle: document.querySelector("#homeTitle"),
  homeSearch: document.querySelector("#homeSearch"),
  homeLive: document.querySelector("#homeLive"),
  homeNext: document.querySelector("#homeNext"),
  homeRecent: document.querySelector("#homeRecent"),
  catalogView: document.querySelector("#catalogView"),
  setlistView: document.querySelector("#setlistView"),
  noListsState: document.querySelector("#noListsState"),
  savedListsGrid: document.querySelector("#savedListsGrid"),
  activeListEditor: document.querySelector("#activeListEditor"),
  activeListTitle: document.querySelector("#activeListTitle"),
  listLimitText: document.querySelector("#listLimitText"),
  createListButton: document.querySelector("#createListButton"),
  createFirstListButton: document.querySelector("#createFirstListButton"),
  deleteListButton: document.querySelector("#deleteListButton"),
  shareListButton: document.querySelector("#shareListButton"),
  setlistItems: document.querySelector("#setlistItems"),
  emptySetlist: document.querySelector("#emptySetlist"),
  setlistCount: document.querySelector("#setlistCount"),
  setlistName: document.querySelector("#setlistName"),
  setlistDate: document.querySelector("#setlistDate"),
  setlistTime: document.querySelector("#setlistTime"),
  setlistNameHint: document.querySelector("#setlistNameHint"),
  listSearchInput: document.querySelector("#listSearchInput"),
  listSearchResults: document.querySelector("#listSearchResults"),
  saveStatus: document.querySelector("#saveStatus"),
  clearSetlistButton: document.querySelector("#clearSetlistButton"),
  viewer: document.querySelector("#viewer"),
  viewerTitle: document.querySelector("#viewerTitle"),
  viewerSubtitle: document.querySelector("#viewerSubtitle"),
  transposedSheet: document.querySelector("#transposedSheet"),
  closeViewer: document.querySelector("#closeViewer"),
  viewerAddButton: document.querySelector("#viewerAddButton"),
  pageViewport: document.querySelector("#pageViewport"),
  transposeDown: document.querySelector("#transposeDown"),
  transposeUp: document.querySelector("#transposeUp"),
  transposeReset: document.querySelector("#transposeReset"),
  currentKey: document.querySelector("#currentKey"),
  transposeAmount: document.querySelector("#transposeAmount"),
  setlistNavigation: document.querySelector("#setlistNavigation"),
  previousHymnButton: document.querySelector("#previousHymnButton"),
  previousHymnName: document.querySelector("#previousHymnName"),
  nextHymnButton: document.querySelector("#nextHymnButton"),
  nextHymnName: document.querySelector("#nextHymnName"),
  setlistPosition: document.querySelector("#setlistPosition"),
  sharedListModal: document.querySelector("#sharedListModal"),
  sharedListTitle: document.querySelector("#sharedListTitle"),
  sharedListSummary: document.querySelector("#sharedListSummary"),
  sharedListItems: document.querySelector("#sharedListItems"),
  closeSharedListButton: document.querySelector("#closeSharedListButton"),
  openSharedListButton: document.querySelector("#openSharedListButton"),
  saveSharedListButton: document.querySelector("#saveSharedListButton"),
  toast: document.querySelector("#toast"),
  installButton: document.querySelector("#installButton"),
  connectionState: document.querySelector("#connectionState"),
  catalogCount: document.querySelector("#catalogCount"),
  updateBanner: document.querySelector("#updateBanner"),
  updateButton: document.querySelector("#updateButton"),
  moveBanner: document.querySelector("#moveBanner"),
  moveButton: document.querySelector("#moveButton"),
  fontSmaller: document.querySelector("#fontSmaller"),
  fontLarger: document.querySelector("#fontLarger"),
  viewModeButton: document.querySelector("#viewModeButton"),
  tipsButton: document.querySelector("#tipsButton"),
  editHymnButton: document.querySelector("#editHymnButton"),
  openImporterButton: document.querySelector("#openImporterButton"),
  importerModal: document.querySelector("#importerModal"),
  importerTitle: document.querySelector("#importerTitle"),
  closeImporterButton: document.querySelector("#closeImporterButton"),
  importTitle: document.querySelector("#importTitle"),
  importArtist: document.querySelector("#importArtist"),
  importKey: document.querySelector("#importKey"),
  importText: document.querySelector("#importText"),
  importError: document.querySelector("#importError"),
  importPreview: document.querySelector("#importPreview"),
  importPreviewKey: document.querySelector("#importPreviewKey"),
  importTransposeDown: document.querySelector("#importTransposeDown"),
  importTransposeUp: document.querySelector("#importTransposeUp"),
  saveLocalButton: document.querySelector("#saveLocalButton"),
  publishButton: document.querySelector("#publishButton"),
  adminButton: document.querySelector("#adminButton"),
  suggestionsButton: document.querySelector("#suggestionsButton"),
  deleteCustomHymnButton: document.querySelector("#deleteCustomHymnButton"),
  catalogTools: document.querySelector("#catalogTools"),
  settingsView: document.querySelector("#settingsView"),
  catalogFilters: document.querySelector("#catalogFilters"),
  themeSwitch: document.querySelector("#themeSwitch"),
  customHymnsNote: document.querySelector("#customHymnsNote"),
  sendCustomHymnsButton: document.querySelector("#sendCustomHymnsButton"),
  restoreHiddenButton: document.querySelector("#restoreHiddenButton"),
  sectionButtons: document.querySelector("#sectionButtons"),
  listsOverview: document.querySelector("#listsOverview"),
  statLists: document.querySelector("#statLists"),
  statUpcoming: document.querySelector("#statUpcoming"),
  statHymns: document.querySelector("#statHymns"),
  listsFilter: document.querySelector("#listsFilter"),
  listsFilterEmpty: document.querySelector("#listsFilterEmpty"),
  newListFab: document.querySelector("#newListFab"),
  backToListsButton: document.querySelector("#backToListsButton"),
  listMenuButton: document.querySelector("#listMenuButton"),
  activeListWhen: document.querySelector("#activeListWhen"),
  activeListNote: document.querySelector("#activeListNote"),
  activeListCount: document.querySelector("#activeListCount"),
  playListButton: document.querySelector("#playListButton"),
  listDetails: document.querySelector("#listDetails"),
  setlistNote: document.querySelector("#setlistNote"),
  viewerNote: document.querySelector("#viewerNote"),
  actionSheet: document.querySelector("#actionSheet"),
  actionSheetTitle: document.querySelector("#actionSheetTitle"),
  actionSheetBody: document.querySelector("#actionSheetBody"),
  actionSheetClose: document.querySelector("#actionSheetClose"),
  liveBar: document.querySelector("#liveBar"),
  liveBarText: document.querySelector("#liveBarText"),
  liveBarAction: document.querySelector("#liveBarAction"),
  liveBarStop: document.querySelector("#liveBarStop"),
  viewerLiveChip: document.querySelector("#viewerLiveChip"),
  viewerLiveChipText: document.querySelector("#viewerLiveChipText"),
  groupsView: document.querySelector("#groupsView"),
  groupsBody: document.querySelector("#groupsBody"),
  groupsTabBadge: document.querySelector("#groupsTabBadge"),
  categoryChip: document.querySelector("#categoryChip"),
  signalBar: document.querySelector("#signalBar"),
  signalBanner: document.querySelector("#signalBanner"),
  signalVibrateToggle: document.querySelector("#signalVibrateToggle"),
  keepAwakeToggle: document.querySelector("#keepAwakeToggle"),
  roleChip: document.querySelector("#roleChip"),
  roleSettingText: document.querySelector("#roleSettingText"),
  roleSettingButton: document.querySelector("#roleSettingButton")
};

// ---------- Tono y notas de cada alabanza dentro de un listado ----------

function sanitizeListKeys(raw, numbers) {
  const keys = {};
  if (!raw || typeof raw !== "object") return keys;
  numbers.forEach((number) => {
    const value = Number(raw[number]);
    if (Number.isInteger(value) && value >= -11 && value <= 11) keys[number] = value;
  });
  return keys;
}

function sanitizeListNotes(raw, numbers) {
  const notes = {};
  if (!raw || typeof raw !== "object") return notes;
  numbers.forEach((number) => {
    const text = String(raw[number] ?? "").trim().slice(0, 200);
    if (text) notes[number] = text;
  });
  return notes;
}

// Tono de una alabanza en un listado: el que se eligió para ese servicio o, si no, el de siempre.
function listShift(list, number) {
  const value = list?.keys?.[number];
  return Number.isInteger(value) ? value : getTranspose(number);
}

function currentShift(number = currentHymn?.number) {
  if (number == null) return 0;
  const list = getViewerList();
  return list ? listShift(list, number) : getTranspose(number);
}

function hymnKeyLabel(hymn, shift) {
  return transposeKey(hymn.originalKey, shift, hymn.preferFlats);
}

function currentHymnNote() {
  if (!currentHymn) return "";
  const list = getViewerList();
  return list?.notes?.[currentHymn.number] || "";
}

function updateViewerNote() {
  const note = currentHymnNote();
  elements.viewerNote.textContent = note;
  elements.viewerNote.classList.toggle("hidden", !note);
}

// ---------- Hoja de opciones (abre desde abajo) ----------

let sheetOpenedAt = 0;

function openSheet(title, build) {
  scheduleNavSync();
  sheetOpenedAt = Date.now();
  elements.actionSheetTitle.textContent = title;
  elements.actionSheetBody.replaceChildren();
  build(elements.actionSheetBody);
  elements.actionSheet.classList.remove("hidden");
  const focusable = elements.actionSheetBody.querySelector("input, textarea, button:not(:disabled)");
  if (focusable && focusable.matches("input, textarea")) setTimeout(() => focusable.focus(), 60);
}

function closeSheet() {
  scheduleNavSync();
  elements.actionSheet.classList.add("hidden");
  elements.actionSheetBody.replaceChildren();
}

function isSheetOpen() {
  return !elements.actionSheet.classList.contains("hidden");
}

function sheetAction(label, onClick, { danger = false, disabled = false, hint = "" } = {}) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `sheet-action${danger ? " danger-text" : ""}`;
  button.disabled = disabled;
  button.innerHTML = `<span>${escapeHtml(label)}</span>${hint ? `<small>${escapeHtml(hint)}</small>` : ""}`;
  button.addEventListener("click", onClick);
  return button;
}

// ---------- Pantallas de Listados ----------

let listDetailOpen = false;
let listFilter = "upcoming";

function openListDetail(listId, { expandDetails = false } = {}) {
  scheduleNavSync();
  if (!savedLists.some((list) => list.id === listId)) return;
  activeListId = listId;
  listDetailOpen = true;
  persistLists();
  elements.listSearchInput.value = "";
  elements.listDetails.open = expandDetails;
  renderListManager();
  updateViewerAddButton();
  window.scrollTo({ top: 0 });
}

function closeListDetail() {
  scheduleNavSync();
  listDetailOpen = false;
  renderListManager();
  window.scrollTo({ top: 0 });
}

function renderListStats() {
  const upcoming = savedLists.filter((list) => list.date && !isPastList(list)).length;
  const allHymns = new Set(savedLists.flatMap((list) => list.hymns));
  elements.statLists.textContent = String(savedLists.length);
  elements.statUpcoming.textContent = String(upcoming);
  elements.statHymns.textContent = String(allHymns.size);
}

function listCardTile(list) {
  const date = listDateObject(list);
  if (!date) return '<span class="date-tile no-date" aria-hidden="true">♫</span>';
  return `
    <span class="date-tile" aria-hidden="true">
      <small>${WEEKDAYS[date.getDay()].slice(0, 3)}</small>
      <strong>${date.getDate()}</strong>
      <small>${MONTHS_SHORT[date.getMonth()]}</small>
    </span>`;
}

function openListMenu() {
  const list = getActiveList();
  if (!list) return;
  openSheet(displayListName(list), (body) => {
    if (isSinger()) {
      const sent = Object.keys(list.sentTo || {}).length;
      body.appendChild(sheetAction("🎤 Enviar a músicos", () => { closeSheet(); openSendToMusicians(list); }, {
        disabled: !list.hymns.length,
        hint: sent ? "Ya lo enviaste: se actualiza con los cambios" : "Les llega al grupo al instante"
      }));
    }
    body.append(
      sheetAction("Compartir por WhatsApp", () => { closeSheet(); shareActiveList(); }, { disabled: !list.hymns.length }),
      sheetAction("Datos del servicio", () => {
        closeSheet();
        elements.listDetails.open = true;
        elements.listDetails.scrollIntoView({ behavior: "smooth", block: "start" });
      }, { hint: "Fecha, hora, nombre y nota" }),
      sheetAction("Vaciar listado", () => { closeSheet(); elements.clearSetlistButton.click(); }, { danger: true, disabled: !list.hymns.length }),
      sheetAction("Eliminar listado", () => { closeSheet(); deleteActiveList(); }, { danger: true })
    );
  });
}

function openRowMenu(number) {
  const list = getActiveList();
  const hymn = hymns.find((item) => item.number === number);
  if (!list || !hymn) return;
  const index = list.hymns.indexOf(number);
  const key = hymnKeyLabel(hymn, listShift(list, number));
  openSheet(`${index + 1}. ${hymn.title}`, (body) => {
    body.append(
      sheetAction("Ver alabanza", () => { closeSheet(); openViewer(number, { source: "setlist", listId: list.id }); }),
      ...(isSinger() ? [] : [sheetAction(`Cambiar tono (${key})`, () => openKeySheet(number))]),
      sheetAction(list.notes?.[number] ? "Editar nota" : "Agregar nota", () => openNoteSheet(number), {
        hint: list.notes?.[number] || "Ej.: entra solo el piano, coro 2 veces"
      }),
      sheetAction("Subir", () => { moveActiveListItem(index, -1); closeSheet(); }, { disabled: index === 0 }),
      sheetAction("Bajar", () => { moveActiveListItem(index, 1); closeSheet(); }, { disabled: index === list.hymns.length - 1 }),
      sheetAction("Quitar del listado", () => { closeSheet(); removeFromActiveList(number); }, { danger: true })
    );
  });
}

function openKeySheet(number) {
  const list = getActiveList();
  const hymn = hymns.find((item) => item.number === number);
  if (!list || !hymn) return;

  openSheet(`Tono para este servicio · ${hymn.title}`, (body) => {
    const intro = document.createElement("p");
    intro.className = "sheet-note";
    intro.textContent = `Original: ${hymn.originalKey}. Este tono solo se usa en “${displayListName(list)}”.`;
    const grid = document.createElement("div");
    grid.className = "key-grid";
    const current = listShift(list, number);
    for (let shift = -5; shift <= 6; shift += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `key-choice${shift === current ? " active" : ""}${shift === 0 ? " original" : ""}`;
      button.innerHTML = `<strong>${escapeHtml(hymnKeyLabel(hymn, shift))}</strong><small>${shift === 0 ? "original" : formatTransposeAmount(shift)}</small>`;
      button.addEventListener("click", () => {
        list.keys = { ...(list.keys || {}), [number]: shift };
        list.updatedAt = Date.now();
        persistLists();
        renderActiveList();
        if (currentHymn?.number === number) liveBroadcast();
        closeSheet();
        showToast(`Tono ${hymnKeyLabel(hymn, shift)} para este listado.`);
      });
      grid.appendChild(button);
    }
    body.append(intro, grid);
  });
}

function openNoteSheet(number) {
  const list = getActiveList();
  const hymn = hymns.find((item) => item.number === number);
  if (!list || !hymn) return;

  openSheet(`Nota · ${hymn.title}`, (body) => {
    const textarea = document.createElement("textarea");
    textarea.className = "sheet-textarea";
    textarea.maxLength = 200;
    textarea.rows = 3;
    textarea.placeholder = "Ej.: Empieza solo el piano. Repetir el coro al final.";
    textarea.value = list.notes?.[number] || "";
    const save = (text) => {
      const notes = { ...(list.notes || {}) };
      if (text) notes[number] = text;
      else delete notes[number];
      list.notes = notes;
      list.updatedAt = Date.now();
      persistLists();
      renderActiveList();
      closeSheet();
    };
    const actions = document.createElement("div");
    actions.className = "sheet-buttons";
    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.className = "primary";
    saveButton.textContent = "Guardar nota";
    saveButton.addEventListener("click", () => save(textarea.value.trim().slice(0, 200)));
    actions.appendChild(saveButton);
    if (list.notes?.[number]) {
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "danger";
      removeButton.textContent = "Borrar nota";
      removeButton.addEventListener("click", () => save(""));
      actions.appendChild(removeButton);
    }
    body.append(textarea, actions);
  });
}

function playActiveList() {
  const list = getActiveList();
  if (!list?.hymns.length) {
    showToast("Agrega alabanzas primero.");
    return;
  }
  openViewer(list.hymns[0], { source: "setlist", listId: list.id });
}

// ---------- Modo director (en vivo) ----------

const LIVE_WS_BASE = SHARED_API.replace(/^http/, "ws");
let liveSession = null;
let liveBroadcastTimer = null;

// Lista "virtual" con la que se mueve el músico: la del director, con sus tonos.
function liveViewerList() {
  const state = liveSession?.state;
  if (!state) return null;
  const available = new Set(hymns.map((hymn) => hymn.number));
  const source = state.list?.hymns?.length ? state.list.hymns : [state.hymn].filter(Boolean);
  const keys = { ...(state.list?.keys || {}) };
  if (state.hymn) keys[state.hymn] = state.shift;
  Object.assign(keys, liveSession.localKeys || {});
  const notes = state.hymn && state.note ? { [state.hymn]: state.note } : {};
  return {
    id: "live",
    name: state.list?.name || "En vivo",
    hymns: source.filter((number) => available.has(number)),
    keys,
    notes
  };
}

function applyLiveState(state) {
  if (!liveSession || !state) return;
  const sameUpdate = liveSession.state?.seq === state.seq && liveSession.state?.at === state.at;
  liveSession.state = state;
  if (!sameUpdate) liveSession.localKeys = {};
  renderLiveUi();
  if (!state.hymn || !hymns.length) return;

  const hymn = hymns.find((item) => item.number === state.hymn);
  if (!hymn) {
    showToast(`El director abrió “${state.title || state.hymn}”, que no está en este teléfono.`);
    return;
  }
  const viewerOpen = !elements.viewer.classList.contains("hidden");
  if (sameUpdate && viewerOpen && currentHymn?.number === state.hymn) return;
  if (!elements.importerModal.classList.contains("hidden")) return; // no interrumpir si está escribiendo
  if (!elements.sharedListModal.classList.contains("hidden")) closeSharedListModal(false);
  if (isSheetOpen()) closeSheet();
  const sameHymn = viewerOpen && currentHymn?.number === state.hymn && viewerContext.source === "live";
  if (sameHymn) {
    // Mismo canto, otro tono: se vuelve a dibujar sin perder dónde iba.
    updateTransposeDisplay();
    renderTransposedSheet();
    updateViewerNote();
    updateSetlistNavigation();
  } else {
    openViewer(state.hymn, { source: "live", listId: "live" });
  }
}

function buildLiveState() {
  if (!currentHymn) return null;
  const list = getViewerList();
  const number = currentHymn.number;
  return {
    hymn: number,
    shift: currentShift(number),
    title: currentHymn.title,
    note: list?.notes?.[number] || "",
    listId: viewerContext.source === "group" ? viewerContext.listId : "",
    list: list && list.hymns.length
      ? {
          name: displayListName(list),
          hymns: list.hymns,
          keys: Object.fromEntries(list.hymns.map((n) => [n, listShift(list, n)]))
        }
      : null
  };
}

function liveBroadcast(immediate = false) {
  if (liveSession?.role !== "director") return;
  clearTimeout(liveBroadcastTimer);
  const send = () => {
    const state = buildLiveState();
    if (!state || !liveSession) return;
    if (groupSend(liveSession.group, { type: "live:state", state }, { quiet: true })) liveSession.lastSent = state;
  };
  if (immediate) send();
  else liveBroadcastTimer = setTimeout(send, 120);
}

function stopLive({ silent = false } = {}) {
  const session = liveSession;
  if (!session) return;
  session.ended = true;
  const conn = groupConns.get(session.group);
  if (session.role === "director") {
    if (conn) {
      conn.stopRequested = true;
      conn.directing = false;
    }
    groupSend(session.group, { type: "live:stop" }, { quiet: true });
    const directedGroup = getGroup(session.group);
    if (directedGroup) directedGroup.live = null;
  } else {
    // Deja de seguir solo esta vez: si el director vuelve a dirigir, se une otra vez.
    groupUnfollowed[session.group] = getGroup(session.group)?.live?.startedAt || 0;
  }
  teardownLive(session);
  if (!silent) showToast(session.role === "director" ? "Terminaste la dirección." : "Dejaste de seguir al director.");
}

function endLiveLocally(message) {
  const session = liveSession;
  if (!session) return;
  session.ended = true;
  teardownLive(session);
  if (message) showToast(message);
}

function teardownLive(session) {
  clearTimeout(liveBroadcastTimer);
  if (liveSession === session) liveSession = null;
  if (viewerContext.source === "live") {
    // En un grupo, cada quien se queda en el listado del director para seguir a su ritmo.
    const listId = session.state?.listId;
    const groupList = session.kind === "group" && listId ? groupListById(session.group, listId) : null;
    viewerContext = groupList && currentHymn && groupList.items.some((item) => item.n === currentHymn.number)
      ? { source: "group", listId, group: session.group }
      : { source: "catalog", listId: null };
    updateTransposeDisplay();
    updateSetlistNavigation();
    updateViewerNote();
  }
  closeSheet();
  renderLiveUi();
  if (session.kind === "group") renderGroups();
}

function liveStatusText() {
  if (!liveSession) return "";
  const { role, code, status, listeners, state } = liveSession;
  if (status !== "online") return `Reconectando… ${code}`;
  if (role === "director") {
    return `${code} · ${listeners} conectado${listeners === 1 ? "" : "s"}`;
  }
  return state?.title ? `${code} · ${state.title}` : `${code} · esperando al director`;
}

function renderLiveUi() {
  const session = liveSession;
  const active = Boolean(session);
  document.body.classList.toggle("live-on", active);
  document.body.classList.toggle("directing", active && session.role === "director");
  elements.liveBar.classList.toggle("hidden", !active);
  elements.liveBar.classList.toggle("offline", active && session.status !== "online");

  elements.viewerLiveChip.classList.toggle("offline", active && session.status !== "online");
  if (active) {
    // Versión corta para la esquina del visor: "29KE · 3 👥" o "29KE".
    const chipName = session.role === "director" ? "Dirigiendo" : "En vivo";
    elements.viewerLiveChipText.textContent = session.status !== "online"
      ? `${chipName} · …`
      : session.role === "director" ? `${chipName} · ${session.listeners}` : chipName;
    elements.viewerLiveChip.title = liveStatusText();
  }
  if (active) {
    elements.liveBarText.textContent = liveStatusText();
    elements.liveBarAction.textContent = session.role === "director" ? "Invitar" : "Ver";
    elements.liveBarStop.textContent = session.role === "director" ? "Terminar" : "Salir";
  }
}

// Opciones del modo en vivo desde la esquina del visor.
function openLiveMenu() {
  if (!liveSession) return;
  const director = liveSession.role === "director";
  openSheet(director ? `Dirigiendo · ${liveSession.code}` : `En vivo · ${liveSession.code}`, (body) => {
    const note = document.createElement("p");
    note.className = "sheet-note";
    note.textContent = liveSession.status !== "online"
      ? "Reconectando… revisa tu internet."
      : director
        ? `${liveSession.listeners} músico${liveSession.listeners === 1 ? "" : "s"} conectado${liveSession.listeners === 1 ? "" : "s"}.`
        : liveSession.state?.title ? `El director está en: ${liveSession.state.title}.` : "Esperando al director.";
    body.appendChild(note);
    if (director) {
      body.append(
        sheetAction("Invitar a los músicos", () => openLiveInvite(), { hint: "Código del grupo y enlace por WhatsApp" }),
        sheetAction("Agregar esta alabanza a mi listado", () => { closeSheet(); elements.viewerAddButton.click(); }, {
          disabled: !currentHymn || elements.viewerAddButton.disabled
        }),
        sheetAction("Terminar la dirección", () => { closeSheet(); confirmStopLive(); }, { danger: true })
      );
    } else {
      body.append(
        sheetAction("Volver a la del director", () => { closeSheet(); showLiveNow(); }),
        sheetAction("Dejar de seguir al director", () => { closeSheet(); confirmStopLive(); }, {
          danger: true,
          hint: "Te quedas en esta alabanza y la mueves tú."
        })
      );
    }
  });
}

function confirmStopLive() {
  if (!liveSession) return;
  const question = liveSession.role === "director"
    ? "¿Terminar la dirección? Cada músico se quedará en la alabanza donde va."
    : "¿Dejar de seguir al director? Te quedas en esta alabanza.";
  if (confirm(question)) stopLive();
}

function showLiveNow() {
  const state = liveSession?.state;
  if (!state?.hymn) {
    showToast("El director todavía no ha abierto ninguna alabanza.");
    return;
  }
  liveSession.localKeys = {};
  if (hymns.some((hymn) => hymn.number === state.hymn)) openViewer(state.hymn, { source: "live", listId: "live" });
}

function openLiveInvite() {
  if (liveSession) openGroupInvite(liveSession.group);
}


// ---------- Ordenar arrastrando (listados personales y de grupo) ----------

const GRIP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
let dragState = null;
let pendingGroupRender = false;

function dragHandleHtml(position) {
  return `<span class="position drag-handle" role="button" aria-label="Mantén y arrastra para mover la alabanza ${position}">${GRIP_SVG}<b>${position}</b></span>`;
}

function enableDragSort(container, onMove) {
  container.querySelectorAll(".drag-handle").forEach((handle) => {
    handle.addEventListener("pointerdown", (event) => beginDrag(event, container, handle, onMove));
  });
}

function beginDrag(event, container, handle, onMove) {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  const rows = [...container.querySelectorAll(":scope > .setlist-row")];
  const row = handle.closest(".setlist-row");
  const from = rows.indexOf(row);
  if (from < 0 || rows.length < 2) return;
  event.preventDefault();
  try { handle.setPointerCapture(event.pointerId); } catch { /* sin captura */ }

  const gap = parseFloat(getComputedStyle(container).rowGap) || 8;
  const tops = rows.map((item) => item.getBoundingClientRect().top + window.scrollY);
  const heights = rows.map((item) => item.offsetHeight);
  const shift = heights[from] + gap;
  const startY = event.clientY + window.scrollY;
  let lastClientY = event.clientY;
  let to = from;
  row.classList.add("dragging");
  container.classList.add("sorting");
  dragState = { pointerId: event.pointerId };
  if (navigator.vibrate) navigator.vibrate(15);

  const update = () => {
    const dy = lastClientY + window.scrollY - startY;
    row.style.transform = `translateY(${dy}px)`;
    const center = tops[from] + heights[from] / 2 + dy;
    to = from;
    for (let i = 0; i < from; i += 1) {
      if (center < tops[i] + heights[i] / 2) { to = i; break; }
    }
    if (to === from) {
      for (let i = rows.length - 1; i > from; i -= 1) {
        if (center > tops[i] + heights[i] / 2) { to = i; break; }
      }
    }
    rows.forEach((other, i) => {
      if (other === row) return;
      let offset = 0;
      if (from < to && i > from && i <= to) offset = -shift;
      if (to < from && i >= to && i < from) offset = shift;
      other.style.transform = offset ? `translateY(${offset}px)` : "";
    });
  };

  // Si se arrastra cerca del borde de la pantalla, la página se mueve sola.
  const scroller = setInterval(() => {
    const edge = 80;
    if (lastClientY < edge) window.scrollBy(0, -14);
    else if (lastClientY > window.innerHeight - edge - 60) window.scrollBy(0, 14);
    else return;
    update();
  }, 16);

  const move = (e) => {
    if (e.pointerId !== event.pointerId) return;
    lastClientY = e.clientY;
    update();
  };
  const end = (e) => {
    if (e.pointerId !== event.pointerId) return;
    clearInterval(scroller);
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", end);
    handle.removeEventListener("pointercancel", end);
    rows.forEach((item) => { item.style.transform = ""; });
    row.classList.remove("dragging");
    container.classList.remove("sorting");
    dragState = null;
    if (to !== from) onMove(from, to);
    if (pendingGroupRender) {
      pendingGroupRender = false;
      renderGroups();
    }
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
}

function moveInArray(array, from, to) {
  const copy = [...array];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

// Selector de tono reutilizable (listados de grupo).
function openKeyPicker({ hymn, current, scopeText, onPick }) {
  openSheet(`Tono · ${hymn.title}`, (body) => {
    const intro = document.createElement("p");
    intro.className = "sheet-note";
    intro.textContent = `Original: ${hymn.originalKey}. ${scopeText}`;
    const grid = document.createElement("div");
    grid.className = "key-grid";
    for (let shift = -5; shift <= 6; shift += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `key-choice${shift === current ? " active" : ""}${shift === 0 ? " original" : ""}`;
      button.innerHTML = `<strong>${escapeHtml(hymnKeyLabel(hymn, shift))}</strong><small>${shift === 0 ? "original" : formatTransposeAmount(shift)}</small>`;
      button.addEventListener("click", () => {
        closeSheet();
        onPick(shift);
      });
      grid.appendChild(button);
    }
    body.append(intro, grid);
  });
}

function sheetField(labelText, input) {
  const label = document.createElement("label");
  label.className = "field";
  const span = document.createElement("span");
  span.textContent = labelText;
  label.append(span, input);
  return label;
}

function makeInput(type, { value = "", maxLength = 0, placeholder = "" } = {}) {
  const input = document.createElement(type === "textarea" ? "textarea" : "input");
  if (type !== "textarea") input.type = type;
  else input.rows = 2;
  input.value = value;
  if (maxLength) input.maxLength = maxLength;
  if (placeholder) input.placeholder = placeholder;
  return input;
}

function sheetButtons(...buttons) {
  const box = document.createElement("div");
  box.className = "sheet-buttons";
  buttons.forEach(([label, className, onClick]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", onClick);
    box.appendChild(button);
  });
  return box;
}

// ---------- Grupos ----------

const MAX_LOCAL_GROUPS = 8;
let groupsState = loadGroupsState();
const groupConns = new Map();
let groupScreen = { code: null, listId: null, tab: "lists" };
const groupUnfollowed = {};

function loadGroupsState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.groups) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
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
  } catch {
    return [];
  }
}

function persistGroups() {
  try {
    localStorage.setItem(STORAGE_KEYS.groups, JSON.stringify(
      groupsState.map(({ code, name, me, members, lists }) => ({ code, name, me, members, lists }))
    ));
  } catch { /* sin almacenamiento */ }
}

function deviceSecret() {
  let secret = "";
  try { secret = localStorage.getItem(STORAGE_KEYS.device) || ""; } catch { /* nada */ }
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(secret)) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    secret = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    try { localStorage.setItem(STORAGE_KEYS.device, secret); } catch { /* nada */ }
  }
  return secret;
}

function savedMyName() {
  try { return localStorage.getItem(STORAGE_KEYS.myName) || ""; } catch { return ""; }
}

function rememberMyName(name) {
  try { localStorage.setItem(STORAGE_KEYS.myName, name); } catch { /* nada */ }
}

function getGroup(code) {
  return groupsState.find((group) => group.code === code) || null;
}

function upsertGroup(code, fields) {
  let group = getGroup(code);
  if (!group) {
    group = { code, name: "Grupo", me: null, members: [], lists: [], live: null };
    groupsState.push(group);
  }
  Object.assign(group, fields);
  return group;
}

function isAdminOf(group) {
  return group?.me?.role === "admin";
}

function isOwnerOf(group) {
  return Boolean(group?.me?.owner);
}


function groupListById(code, listId) {
  return getGroup(code)?.lists.find((list) => list.id === listId) || null;
}

// "Listado hecho por Ana" (los que envía un cantante llevan el micrófono).
function listAuthor(list) {
  return list?.byName ? `${list.singer ? "🎤 " : ""}Listado hecho por ${list.byName}` : "";
}

function groupItemShift(item) {
  return Number.isInteger(item?.k) ? item.k : 0;
}

// El listado del grupo con la misma forma que un listado personal (para el visor).
function groupViewerList(code, listId) {
  const list = groupListById(code, listId);
  if (!list) return null;
  const available = new Set(hymns.map((hymn) => hymn.number));
  const items = list.items.filter((item) => available.has(item.n));
  return {
    id: list.id,
    name: list.name,
    date: list.date,
    time: list.time,
    group: code,
    hymns: items.map((item) => item.n),
    keys: Object.fromEntries(items.map((item) => [item.n, groupItemShift(item)])),
    notes: Object.fromEntries(items.filter((item) => item.o).map((item) => [item.n, item.o]))
  };
}

function groupIsOnline(code) {
  return groupConns.get(code)?.status === "online";
}

function directingGroup(code) {
  return liveSession?.kind === "group" && liveSession.group === code && liveSession.role === "director";
}

function followingGroup(code) {
  return liveSession?.kind === "group" && liveSession.group === code && liveSession.role === "follower";
}

// --- Conexión con el servidor ---

function connectAllGroups() {
  groupsState.forEach((group) => connectGroup(group.code));
}

function connectGroup(code, { joinName = "" } = {}) {
  let conn = groupConns.get(code);
  if (!conn) {
    conn = { code, ws: null, status: "connecting", retries: 0, directing: false };
    groupConns.set(code, conn);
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
    ws = new WebSocket(`${LIVE_WS_BASE}/groups/${code}/ws`);
  } catch {
    scheduleGroupReconnect(conn);
    return conn;
  }
  conn.ws = ws;
  conn.heard = Date.now();
  conn.status = "connecting";

  ws.addEventListener("open", () => {
    if (conn.ws !== ws) return;
    ws.send(JSON.stringify({ type: "auth", secret: deviceSecret(), name: conn.joinName || "", mode: appRole }));
    conn.pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) checkGroupAlive(conn);
    }, 25000);
  });

  ws.addEventListener("message", (event) => {
    if (conn.ws !== ws) return;
    conn.heard = Date.now();
    if (event.data === "pong") return;
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    handleGroupMessage(conn, message);
  });

  ws.addEventListener("close", (event) => {
    if (conn.ws !== ws) return;
    clearInterval(conn.pingTimer);
    conn.status = "offline";
    if (conn.closed) return;
    if (event.code === 4004) {
      removeGroupLocally(code, "Ese grupo ya no existe.");
      return;
    }
    if (event.code === 4003) {
      removeGroupLocally(code, conn.joinName ? "No se pudo entrar al grupo." : "Ya no eres parte de ese grupo.");
      return;
    }
    if (liveSession?.kind === "group" && liveSession.group === code) {
      liveSession.status = "offline";
      renderLiveUi();
    }
    renderGroups();
    scheduleGroupReconnect(conn);
  });
  renderGroups();
  return conn;
}

function scheduleGroupReconnect(conn) {
  const delay = Math.min(20000, 1000 * 2 ** conn.retries);
  conn.retries += 1;
  clearTimeout(conn.retryTimer);
  conn.retryTimer = setTimeout(() => {
    if (groupConns.get(conn.code) === conn && !conn.closed) connectGroup(conn.code);
  }, delay);
}

// A veces la conexión se muere sin avisar (el teléfono durmió o cambió de red) y dejarían de llegar
// los listados: si el servidor no contesta el "ping", se conecta de nuevo.
function checkGroupAlive(conn) {
  const ws = conn.ws;
  const asked = Date.now();
  ws.send("ping");
  clearTimeout(conn.pongTimer);
  conn.pongTimer = setTimeout(() => {
    if (conn.ws === ws && !conn.closed && conn.heard < asked) connectGroup(conn.code);
  }, 4000);
}

function reconnectGroupsIfNeeded() {
  groupConns.forEach((conn, code) => {
    const ws = conn.ws;
    if (!conn.closed && (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING)) {
      conn.retries = 0;
      connectGroup(code);
    } else if (!conn.closed && ws.readyState === WebSocket.OPEN) {
      checkGroupAlive(conn);
    }
  });
}

function disconnectGroup(code) {
  const conn = groupConns.get(code);
  if (!conn) return;
  conn.closed = true;
  clearTimeout(conn.retryTimer);
  clearTimeout(conn.pongTimer);
  clearInterval(conn.pingTimer);
  try { conn.ws?.close(1000); } catch { /* ya cerrada */ }
  groupConns.delete(code);
}

function groupSend(code, message, { quiet = false } = {}) {
  const conn = groupConns.get(code);
  if (conn?.status === "online" && conn.ws?.readyState === WebSocket.OPEN) {
    conn.ws.send(JSON.stringify(message));
    return true;
  }
  if (!quiet) showToast("Sin conexión con el grupo. Revisa tu internet e intenta de nuevo.");
  return false;
}

function removeGroupLocally(code, message) {
  disconnectGroup(code);
  if (liveSession?.kind === "group" && liveSession.group === code) endLiveLocally("");
  groupsState = groupsState.filter((group) => group.code !== code);
  persistGroups();
  if (groupScreen.code === code) groupScreen = { code: null, listId: null, tab: "lists" };
  if (viewerContext.source === "group" && viewerContext.group === code) {
    viewerContext = { source: "catalog", listId: null };
    updateSetlistNavigation();
    updateViewerNote();
  }
  renderGroups();
  if (message) showToast(message);
}

// Aviso cuando el grupo pasa a esta persona (el administrador principal anterior salió o dejó de usar la app).
function showNewOwnerNotice(group) {
  openSheet("Ahora eres el administrador principal", (body) => {
    const text = document.createElement("p");
    text.className = "sheet-message";
    text.textContent = `El grupo “${group.name}” pasó a ti porque el administrador principal anterior salió o dejó de usar la app. Ahora puedes:`;
    const list = document.createElement("ul");
    list.className = "sheet-message";
    ["Hacer administradores a otros o quitarles ese permiso", "Quitar personas del grupo", "Crear listados y dirigir", "Eliminar el grupo"].forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      list.appendChild(li);
    });
    body.append(text, list, sheetButtons(["Entendido", "primary", () => {
      groupSend(group.code, { type: "owner:seen" });
      if (group.me) group.me.ownerNotice = false;
      closeSheet();
    }]));
  });
}

function handleGroupMessage(conn, message) {
  const code = conn.code;
  const group = getGroup(code);
  switch (message.type) {
    case "snapshot": {
      const updated = upsertGroup(code, {
        name: message.group.name,
        me: message.me,
        members: message.members,
        lists: message.lists,
        live: message.live
      });
      conn.status = "online";
      conn.retries = 0;
      const wasJoining = Boolean(conn.joinName);
      conn.joinName = "";
      persistGroups();
      if (wasJoining) {
        groupScreen = { code, listId: null, tab: "lists" };
        showToast(`Ya estás en el grupo “${updated.name}”.`);
      }
      renderGroups();
      refreshGroupViewer();
      syncGroupLive(code);
      if (message.me?.ownerNotice) showNewOwnerNotice(updated);
      return;
    }
    case "members": {
      if (!group) return;
      group.members = message.members;
      const mine = message.members.find((member) => member.id === group.me?.id);
      if (mine && group.me && (mine.role !== group.me.role || mine.owner !== Boolean(group.me.owner))) {
        showToast(mine.role === "admin"
          ? `Ahora eres administrador de “${group.name}”.`
          : `Ya no eres administrador de “${group.name}”.`);
        group.me = { ...group.me, role: mine.role, owner: mine.owner };
      }
      persistGroups();
      if (liveSession?.kind === "group" && liveSession.group === code) {
        liveSession.listeners = groupListeners(group);
        renderLiveUi();
      }
      renderGroups();
      return;
    }
    case "group":
      if (!group) return;
      group.name = message.group.name;
      persistGroups();
      renderGroups();
      return;
    case "list": {
      if (!group) return;
      const index = group.lists.findIndex((list) => list.id === message.list.id);
      if (index >= 0) group.lists[index] = message.list;
      else group.lists.push(message.list);
      persistGroups();
      renderGroups();
      refreshGroupViewer(message.list.id);
      ensureListHymns(message.list);
      return;
    }
    case "list-created":
      rememberSentList(code, message.ref, message.id);
      if (conn.pendingOpen && conn.pendingOpen === message.ref) {
        conn.pendingOpen = null;
        groupScreen = { code, listId: message.id, tab: "lists" };
        renderGroups();
        window.scrollTo({ top: 0 });
      }
      return;
    case "list-deleted":
      if (!group) return;
      group.lists = group.lists.filter((list) => list.id !== message.id);
      persistGroups();
      if (groupScreen.code === code && groupScreen.listId === message.id) groupScreen.listId = null;
      if (viewerContext.source === "group" && viewerContext.listId === message.id) {
        viewerContext = { source: "catalog", listId: null };
        updateSetlistNavigation();
        updateViewerNote();
      }
      renderGroups();
      return;
    case "live":
      if (!group) return;
      group.live = message.live;
      syncGroupLive(code);
      return;
    case "live-state":
      if (!group?.live) return;
      group.live.state = message.state;
      syncGroupLive(code);
      return;
    case "live-ended":
      if (!group) return;
      group.live = null;
      syncGroupLive(code);
      return;
    case "live-signal":
      if (!group?.live) return;
      group.live.signal = message.signal;
      if (followingGroup(code) && !isSinger()) receiveSignal(message.signal);
      return;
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

// Si el listado trae una alabanza publicada que este teléfono no tiene, se baja (una vez por número).
const askedHymns = new Set();

function ensureListHymns(list) {
  const missing = list.items.filter((item) => !askedHymns.has(item.n) && !hymns.some((hymn) => hymn.number === item.n));
  if (!hymns.length || !missing.length) return;
  missing.forEach((item) => askedHymns.add(item.n));
  refreshSharedSongsAndRender().then(renderGroups);
}

function groupListeners(group) {
  const directorId = group.live?.directorId || group.me?.id;
  return (group.members || []).filter((member) => member.online && member.id !== directorId).length;
}

// Une al músico con lo que el director está mostrando (o termina, si el director salió).
function syncGroupLive(code) {
  const group = getGroup(code);
  if (!group) return;
  if (isSinger()) {
    renderGroups();
    return;
  }
  const live = group.live;
  const conn = groupConns.get(code);
  const mine = liveSession?.kind === "group" && liveSession.group === code;

  if (!live) {
    if (mine) {
      const wasDirector = liveSession.role === "director";
      const stoppedByMe = conn?.stopRequested;
      endLiveLocally(wasDirector
        ? (stoppedByMe ? "" : "Se cortó la dirección. Toca “Dirigir” para volver a dirigir.")
        : "El director terminó. Sigue a tu ritmo desde donde ibas.");
    }
    if (conn) {
      conn.directing = false;
      conn.stopRequested = false;
    }
    renderGroups();
    return;
  }

  if (live.directorId === group.me?.id) {
    // Solo dirige el teléfono que tocó "Dirigir".
    if (conn?.directing) {
      if (!mine) {
        if (liveSession) stopLive({ silent: true });
        liveSession = groupLiveSession(code, "director");
        liveSession.listeners = groupListeners(group);
        renderLiveUi();
        liveBroadcast(true);
      } else {
        liveSession.status = "online";
        liveSession.listeners = groupListeners(group);
        renderLiveUi();
      }
    }
    renderGroups();
    return;
  }

  if (groupUnfollowed[code] === live.startedAt) {
    renderGroups();
    return;
  }
  if (!mine || liveSession.role !== "follower") {
    if (liveSession) stopLive({ silent: true });
    liveSession = groupLiveSession(code, "follower");
  }
  liveSession.status = "online";
  liveSession.listeners = groupListeners(group);
  if (live.state) applyLiveState(live.state);
  else renderLiveUi();
  showRecentSignal(live);
  renderGroups();
}

function groupLiveSession(code, role) {
  return {
    kind: "group",
    group: code,
    role,
    code: getGroup(code)?.name || "Grupo",
    status: "online",
    listeners: 0,
    state: null,
    localKeys: {},
    ended: false
  };
}

function startGroupDirecting(code, listId = null) {
  const group = getGroup(code);
  if (!isAdminOf(group)) {
    showToast("Solo el administrador del grupo puede dirigir.");
    return;
  }
  const conn = groupConns.get(code);
  if (!directingGroup(code)) {
    if (!groupSend(code, { type: "live:start" })) return;
    conn.directing = true;
    conn.stopRequested = false;
    if (liveSession && !(liveSession.kind === "group" && liveSession.group === code)) stopLive({ silent: true });
    showToast("Estás dirigiendo. Toca una parte de la letra para llevar a todos ahí.");
  }
  if (listId) {
    const list = groupViewerList(code, listId);
    if (list?.hymns.length) openViewer(list.hymns[0], { source: "group", listId, group: code });
  }
}

function followGroupAgain(code) {
  delete groupUnfollowed[code];
  syncGroupLive(code);
}

// Si cambia el listado que se está viendo (otro cambió el tono u ordenó), se actualiza el visor.
function refreshGroupViewer(listId) {
  if (elements.viewer.classList.contains("hidden") || !currentHymn) return;
  if (viewerContext.source !== "group" || (listId && viewerContext.listId !== listId)) return;
  const before = elements.currentKey.textContent;
  updateTransposeDisplay();
  if (before !== elements.currentKey.textContent) renderTransposedSheet();
  updateSetlistNavigation();
  updateViewerNote();
  liveBroadcast();
}

// --- Cambios en los listados del grupo ---

function setGroupKey(code, listId, number, shift) {
  const list = groupListById(code, listId);
  const item = list?.items.find((entry) => entry.n === number);
  if (!item) return;
  if (!groupSend(code, { type: "list:key", id: listId, n: number, shift })) return;
  item.k = shift;
  persistGroups();
  renderGroups();
  refreshGroupViewer(listId);
}

function reorderGroupList(code, listId, from, to) {
  const list = groupListById(code, listId);
  if (!list) return;
  const items = moveInArray(list.items, from, to);
  if (!groupSend(code, { type: "list:order", id: listId, order: items.map((item) => item.n) })) {
    renderGroups();
    return;
  }
  list.items = items;
  persistGroups();
  renderGroups();
  refreshGroupViewer(listId);
}

function addToGroupList(code, listId, number) {
  const list = groupListById(code, listId);
  if (!list || list.items.some((item) => item.n === number)) return;
  if (number >= CUSTOM_HYMN_START) {
    showToast("Esa alabanza está solo en tu teléfono. Publícala para todos antes de agregarla al grupo.");
    return;
  }
  if (!groupSend(code, { type: "list:add", id: listId, n: number })) return;
  list.items.push({ n: number });
  renderGroups();
}

// --- Pantallas ---

const GROUP_ICON_USERS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.2c3 .1 5.5 2 5.5 5"/></svg>';
const GROUP_ICON_LIVE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.2"/><path d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2"/></svg>';
const ICON_BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
const ICON_MORE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>';
const ICON_KEBAB = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/></svg>';

function initials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "?";
}

function updateGroupsTabBadge() {
  const anyLive = groupsState.some((group) => group.live);
  elements.groupsTabBadge.classList.toggle("hidden", !anyLive);
}

function renderGroups() {
  scheduleNavSync();
  updateGroupsTabBadge();
  if (elements.homeView.classList.contains("active")) renderHome();
  if (dragState) {
    pendingGroupRender = true;
    return;
  }
  const body = elements.groupsBody;
  const oldSearch = body.querySelector("#groupSearchInput");
  const keep = oldSearch ? { value: oldSearch.value, focused: document.activeElement === oldSearch } : null;
  // Si es la misma pantalla (llegó un cambio), se conserva dónde estaba la persona.
  const screenKey = `${groupScreen.code}|${groupScreen.listId}|${groupScreen.tab}`;
  const sameScreen = body.dataset.screen === screenKey;
  const scrollY = window.scrollY;
  body.style.minHeight = sameScreen ? `${body.offsetHeight}px` : "";

  let group = groupScreen.code ? getGroup(groupScreen.code) : null;
  if (groupScreen.code && !group) groupScreen = { code: null, listId: null, tab: "lists" };
  if (group && groupScreen.listId && !groupListById(group.code, groupScreen.listId)) groupScreen.listId = null;

  if (!group) body.innerHTML = groupsHomeHtml();
  else if (groupScreen.listId) body.innerHTML = groupListHtml(group, groupListById(group.code, groupScreen.listId));
  else body.innerHTML = groupDetailHtml(group);

  const items = body.querySelector("#groupSetlistItems");
  if (items && group) {
    enableDragSort(items, (from, to) => reorderGroupList(group.code, groupScreen.listId, from, to));
  }
  const search = body.querySelector("#groupSearchInput");
  if (search) {
    search.addEventListener("input", renderGroupSearch);
    if (keep) {
      search.value = keep.value;
      renderGroupSearch();
      if (keep.focused) search.focus({ preventScroll: true });
    }
  }
  body.dataset.screen = screenKey;
  if (sameScreen) {
    window.scrollTo({ top: scrollY });
    body.style.minHeight = "";
  }
}

function groupsHomeHtml() {
  const cards = groupsState.map((group) => {
    const online = (group.members || []).filter((m) => m.online).length;
    const count = (group.members || []).length;
    const role = isSinger() ? "Cantante" : isAdminOf(group) ? "Administrador" : "Músico";
    const live = group.live && !isSinger()
      ? `<span class="group-live-tag">● ${directingGroup(group.code) ? "Estás dirigiendo" : "En vivo ahora"}</span>`
      : "";
    return `
      <button type="button" class="saved-list-card group-card" data-action="open-group" data-code="${group.code}">
        <span class="date-tile group-tile" aria-hidden="true"><strong>${escapeHtml(initials(group.name))}</strong></span>
        <span class="saved-list-copy">
          <strong>${escapeHtml(group.name)}</strong>
          <small class="list-when-label">${role} · ${count} miembro${count === 1 ? "" : "s"}${groupIsOnline(group.code) ? ` · ${online} en línea` : " · sin conexión"}</small>
          ${live}
        </span>
        <span class="chevron" aria-hidden="true">›</span>
      </button>`;
  }).join("");

  return `
    <div class="list-manager-heading">
      <div>
        <h2>Grupos</h2>
        <p>${isSinger() ? "Únete al grupo de tus músicos para enviarles tus listados." : "Listados compartidos con tus músicos, siempre al día."}</p>
      </div>
    </div>
    ${groupsState.length
      ? `<div class="saved-lists-grid">${cards}</div>`
      : `<div class="no-lists-state">
          <div class="no-lists-icon group-empty-icon">${GROUP_ICON_USERS}</div>
          <h3>${isSinger() ? "Envía tus alabanzas a los músicos" : "Tu ministerio en un solo lugar"}</h3>
          <p>${isSinger()
            ? "Pide a los músicos el código o el enlace de su grupo y únete. Lo que envíes les llegará al instante."
            : "En un grupo todos ven los mismos listados, en el mismo orden y tono. El administrador puede dirigir y a todos se les abre la misma alabanza."}</p>
        </div>`}
    <div class="group-home-actions">
      ${isSinger() ? "" : '<button type="button" class="primary" data-action="create-group">Crear grupo</button>'}
      <button type="button" class="${isSinger() ? "primary" : "secondary-dark"}" data-action="join-group">Unirme a un grupo</button>
    </div>`;
}

function groupLiveBoxHtml(group) {
  const admin = isAdminOf(group);
  const online = groupIsOnline(group.code);
  const someoneElseDirects = group.live && group.live.directorId !== group.me?.id;
  if (admin && !someoneElseDirects) {
    if (directingGroup(group.code)) {
      const listeners = groupListeners(group);
      return `
        <section class="live-card is-live">
          <span class="live-card-icon" aria-hidden="true">${GROUP_ICON_LIVE}</span>
          <div class="live-card-copy">
            <h3>Estás dirigiendo</h3>
            <p>${listeners} músico${listeners === 1 ? "" : "s"} conectado${listeners === 1 ? "" : "s"}. Lo que abras les aparece a todos.</p>
          </div>
          <div class="live-card-actions">
            <button type="button" class="primary compact" data-action="group-show-current">Ver alabanza</button>
            <button type="button" class="secondary-dark compact" data-action="group-stop-live">Terminar</button>
          </div>
        </section>`;
    }
    return `
      <section class="live-card">
        <span class="live-card-icon" aria-hidden="true">${GROUP_ICON_LIVE}</span>
        <div class="live-card-copy">
          <h3>Dirigir al grupo</h3>
          <p>Al tocar “Dirigir”, a todos los del grupo se les abrirá lo que tú tengas en pantalla.</p>
        </div>
        <div class="live-card-actions">
          <button type="button" class="primary compact" data-action="group-start-live" ${online ? "" : "disabled"}>Dirigir</button>
        </div>
      </section>`;
  }
  if (group.live) {
    const following = followingGroup(group.code);
    const title = group.live.state?.title;
    const director = group.members.find((member) => member.id === group.live.directorId)?.name;
    return `
      <section class="live-card is-live">
        <span class="live-card-icon" aria-hidden="true">${GROUP_ICON_LIVE}</span>
        <div class="live-card-copy">
          <h3>${director ? `${escapeHtml(director)} está dirigiendo` : "El director está dirigiendo"}</h3>
          <p>${title ? `Ahora: ${escapeHtml(title)}.` : "Esperando la primera alabanza."} ${following ? "Se te abre sola." : "Dejaste de seguirlo."}</p>
        </div>
        <div class="live-card-actions">
          ${following
            ? `<button type="button" class="primary compact" data-action="group-show-current">Ver alabanza</button>
               <button type="button" class="secondary-dark compact" data-action="group-unfollow">Dejar de seguir</button>`
            : `<button type="button" class="primary compact" data-action="group-follow">Seguir al director</button>`}
          ${admin ? `<button type="button" class="secondary-dark compact" data-action="group-start-live">Dirigir yo</button>` : ""}
        </div>
      </section>`;
  }
  return `<p class="group-hint">Cuando el administrador toque “Dirigir”, la alabanza se abrirá sola en tu teléfono.</p>`;
}

function groupListCardHtml(list) {
  const time = list.time ? formatTime12(list.time) : "";
  const count = `${list.items.length} alabanza${list.items.length === 1 ? "" : "s"}`;
  const titles = list.items
    .map((item) => hymns.find((hymn) => hymn.number === item.n)?.title)
    .filter(Boolean)
    .slice(0, 3)
    .join(" · ");
  const past = isPastList(list);
  return `
    <button type="button" class="saved-list-card${past ? " past" : ""}" data-action="open-group-list" data-id="${escapeHtml(list.id)}">
      ${listCardTile(list)}
      <span class="saved-list-copy">
        <strong>${escapeHtml(list.name)}</strong>
        <small class="list-when-label">${escapeHtml([time, count].filter(Boolean).join(" · "))}</small>
        ${list.byName ? `<span class="${list.singer ? "singer-tag" : "author-tag"}">${escapeHtml(listAuthor(list))}</span>` : ""}
        ${titles ? `<span class="saved-list-preview">${escapeHtml(titles)}</span>` : ""}
      </span>
      <span class="chevron" aria-hidden="true">›</span>
    </button>`;
}

function sortGroupLists(lists) {
  return [...lists].sort((a, b) => {
    const keyA = `${a.date || "9999"} ${a.time || "99:99"}`;
    const keyB = `${b.date || "9999"} ${b.time || "99:99"}`;
    return keyA.localeCompare(keyB);
  });
}

function groupListsPanelHtml(group) {
  const upcoming = sortGroupLists(group.lists.filter((list) => !isPastList(list)));
  const past = sortGroupLists(group.lists.filter((list) => isPastList(list))).reverse();
  return `
    <div class="group-actions">
      <button type="button" class="primary" data-action="group-new-list">+ Nuevo listado</button>
      ${savedLists.length ? `<button type="button" class="secondary-dark" data-action="group-copy-list">${isSinger() ? "Enviar uno mío" : "Copiar uno mío"}</button>` : ""}
    </div>
    ${upcoming.length ? `<div class="saved-lists-grid">${upcoming.map(groupListCardHtml).join("")}</div>` : ""}
    ${!group.lists.length ? `<p class="empty-state">${isSinger()
      ? "Todavía no has enviado listados. Crea uno aquí o envía uno de tus listados: les llegará a los músicos."
      : "Todavía no hay listados. Crea el primero y les llegará a todos."}</p>` : ""}
    ${past.length ? `<h4 class="group-subheading">Pasados</h4><div class="saved-lists-grid">${past.map(groupListCardHtml).join("")}</div>` : ""}
    <p class="group-hint">Los listados se borran solos un mes después de su fecha.</p>`;
}

function groupHistoryHtml(group) {
  const uses = new Map();
  group.lists.forEach((list) => {
    list.items.forEach((item) => {
      const entry = uses.get(item.n) || { n: item.n, lists: [] };
      entry.lists.push(list);
      uses.set(item.n, entry);
    });
  });
  const rows = [...uses.values()]
    .map((entry) => ({ ...entry, hymn: hymns.find((hymn) => hymn.number === entry.n) }))
    .filter((entry) => entry.hymn)
    .sort((a, b) => b.lists.length - a.lists.length || a.hymn.title.localeCompare(b.hymn.title));
  const repeated = rows.filter((row) => row.lists.length > 1).length;

  if (!rows.length) {
    return '<p class="empty-state">Todavía no hay alabanzas en los listados de este mes.</p>';
  }
  return `
    <p class="group-hint history-summary">${repeated
      ? `<strong>${repeated} alabanza${repeated === 1 ? " se repitió" : "s se repitieron"}</strong> en los listados del último mes.`
      : "Ninguna alabanza se ha repetido en el último mes."}</p>
    <div class="history-list">
      ${rows.map((row) => {
        const dates = sortGroupLists(row.lists)
          .map((list) => formatListWhen({ date: list.date }) || list.name)
          .join(" · ");
        const times = row.lists.length;
        return `
          <div class="history-row${times > 1 ? " repeated" : ""}">
            <span class="history-copy">
              <strong>${escapeHtml(row.hymn.title)}</strong>
              <small>${escapeHtml(dates)}</small>
            </span>
            <span class="history-count">${times > 1 ? `Se repitió · ${times} veces` : "1 vez"}</span>
          </div>`;
      }).join("")}
    </div>`;
}

function groupMembersHtml(group) {
  const admin = isAdminOf(group);
  const rows = (group.members || []).map((member) => {
    const me = member.id === group.me?.id;
    return `
      <div class="member-row">
        <span class="member-avatar">${escapeHtml(initials(member.name))}</span>
        <span class="member-copy">
          <strong>${escapeHtml(member.name)}${me ? " (tú)" : ""}</strong>
          <small>${member.owner ? "Administrador principal" : member.role === "admin" ? "Administrador" : "Músico"}</small>
        </span>
        <span class="online-dot${member.online ? " on" : ""}" title="${member.online ? "En línea" : "Desconectado"}"></span>
        ${!me && !member.owner && isOwnerOf(group) ? `<button type="button" class="kebab" data-action="group-member-menu" data-id="${escapeHtml(member.id)}" aria-label="Opciones de ${escapeHtml(member.name)}">${ICON_KEBAB}</button>` : ""}
      </div>`;
  }).join("");
  return `
    ${isOwnerOf(group) ? `<p class="group-hint">Puedes hacer administradores a los que quieras: podrán cambiar cualquier listado, quitar alabanzas y dirigir. Solo tú puedes quitar personas, nombrar administradores y eliminar el grupo. Toca ⋮ junto a un músico.</p>` : ""}
    <div class="members-list">${rows}</div>
    <button type="button" class="share-button group-invite-button" data-action="group-invite">Invitar músicos</button>`;
}

function groupDetailHtml(group) {
  const online = groupIsOnline(group.code);
  const tab = groupScreen.tab;
  const tabButton = (id, label) =>
    `<button type="button" role="tab" data-action="group-tab" data-tab="${id}" class="${tab === id ? "active" : ""}" aria-selected="${tab === id}">${label}</button>`;
  const panel = tab === "history" ? groupHistoryHtml(group) : tab === "members" ? groupMembersHtml(group) : groupListsPanelHtml(group);
  const count = (group.members || []).length;
  return `
    <div class="list-detail-bar">
      <button type="button" class="icon-round" data-action="groups-home" aria-label="Volver a los grupos">${ICON_BACK}</button>
      <div class="list-detail-title">
        <h3>${escapeHtml(group.name)}</h3>
        <span class="list-detail-when">Código ${group.code} · ${count} miembro${count === 1 ? "" : "s"}${online ? "" : " · sin conexión"}</span>
      </div>
      <button type="button" class="icon-round" data-action="group-menu" aria-label="Opciones del grupo">${ICON_MORE}</button>
    </div>
    ${isSinger()
      ? `<p class="group-hint singer-hint">🎤 Estás como cantante: aquí ves solo los listados que tú envías. Los músicos los ven todos y les ponen el tono.</p>
         ${groupListsPanelHtml(group)}`
      : `${groupLiveBoxHtml(group)}
    <div class="segmented list-filter" role="tablist" aria-label="Secciones del grupo">
      ${tabButton("lists", "Listados")}
      ${tabButton("history", "Historial")}
      ${tabButton("members", "Miembros")}
    </div>
    ${panel}`}`;
}

function groupListHtml(group, list) {
  const admin = canManageGroupList(group, list);
  const singer = isSinger();
  const online = groupIsOnline(group.code);
  const rows = list.items.map((item, index) => {
    const hymn = hymns.find((entry) => entry.number === item.n);
    if (!hymn) return "";
    const shift = groupItemShift(item);
    const key = hymnKeyLabel(hymn, shift);
    return `
      <article class="setlist-row${admin ? "" : " no-menu"}" data-n="${item.n}">
        ${dragHandleHtml(index + 1)}
        <button type="button" class="setlist-open" data-action="group-open-hymn" data-n="${item.n}">
          <strong>${escapeHtml(hymn.title)}</strong>
          <small>${escapeHtml([hymn.artist, `Alabanza ${hymn.number}`].filter(Boolean).join(" · "))}</small>
          ${item.o ? `<span class="setlist-note">${escapeHtml(item.o)}</span>` : ""}
        </button>
        ${singer ? "" : `<button type="button" class="key-pill${shift !== 0 ? " changed" : ""}" data-action="group-key" data-n="${item.n}" aria-label="Tono ${escapeHtml(key)}. Cambiar tono">${escapeHtml(key)}</button>`}
        ${admin ? `<button type="button" class="kebab" data-action="group-row-menu" data-n="${item.n}" aria-label="Opciones de ${escapeHtml(hymn.title)}">${ICON_KEBAB}</button>` : ""}
      </article>`;
  }).join("");

  return `
    <div class="list-detail-bar">
      <button type="button" class="icon-round" data-action="group-back" aria-label="Volver al grupo">${ICON_BACK}</button>
      <div class="list-detail-title">
        <h3>${escapeHtml(list.name)}</h3>
        <span class="list-detail-when">${escapeHtml(formatListWhen(list) || "Sin fecha")} · ${escapeHtml(group.name)}</span>
        ${list.byName ? `<span class="list-detail-when">${escapeHtml(listAuthor(list))}</span>` : ""}
      </div>
      ${admin ? `<button type="button" class="icon-round" data-action="group-list-menu" aria-label="Opciones del listado">${ICON_MORE}</button>` : "<span></span>"}
    </div>
    ${list.note ? `<p class="list-general-note">${escapeHtml(list.note)}</p>` : ""}
    <div class="list-hero-actions group-list-actions${isAdminOf(group) && !singer ? "" : " single"}">
      <button type="button" class="primary" data-action="group-play" ${list.items.length ? "" : "disabled"}>▶ Empezar</button>
      ${isAdminOf(group) && !singer ? `<button type="button" class="live-button" data-action="group-direct-list" ${online && list.items.length ? "" : "disabled"}>${directingGroup(group.code) ? "● Dirigiendo" : "Dirigir"}</button>` : ""}
    </div>
    <div class="list-search add-card">
      <h4>Agregar alabanzas</h4>
      <label class="search-box">
        <span class="sr-only">Buscar alabanza para agregar</span>
        <svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input id="groupSearchInput" type="search" placeholder="Número, nombre o artista" autocomplete="off">
      </label>
      <div id="groupSearchResults" class="list-search-results hidden" aria-live="polite"></div>
    </div>
    <div class="setlist-heading">
      <h4>Alabanzas <span class="count-pill">${list.items.length}</span></h4>
      <p class="save-status">${online ? "Los cambios les llegan a todos." : "Sin conexión: no se pueden hacer cambios."}</p>
    </div>
    <div id="groupSetlistItems" class="setlist-items">${rows}</div>
    ${list.items.length ? "" : '<p class="empty-state">Busca alabanzas arriba para agregarlas.</p>'}
    ${singer
      ? '<p class="group-hint">Agrega, quita u ordena manteniendo y arrastrando el número. Los músicos lo ven al instante y le ponen el tono.</p>'
      : admin ? "" : '<p class="group-hint">Puedes agregar alabanzas, ordenar manteniendo y arrastrando el número, y cambiar el tono tocando la ficha azul. Solo el administrador quita alabanzas.</p>'}`;
}

function renderGroupSearch() {
  const input = elements.groupsBody.querySelector("#groupSearchInput");
  const box = elements.groupsBody.querySelector("#groupSearchResults");
  const list = groupListById(groupScreen.code, groupScreen.listId);
  if (!input || !box || !list) return;
  const query = normalize(input.value.trim());
  if (!query) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }
  const matches = hymns.filter((hymn) =>
    !hymn.custom && (
      String(hymn.number).startsWith(query) ||
      normalize(hymn.title).includes(query) ||
      normalize(hymn.artist || "").includes(query)
    )
  ).slice(0, 8);
  box.classList.remove("hidden");
  if (!matches.length) {
    box.innerHTML = '<p class="list-search-empty">No se encontraron alabanzas.</p>';
    return;
  }
  box.innerHTML = matches.map((hymn) => {
    const added = list.items.some((item) => item.n === hymn.number);
    return `
      <button type="button" class="list-search-row${added ? " added" : ""}" data-action="group-add-hymn" data-n="${hymn.number}" ${added ? "disabled" : ""}>
        <span class="hymn-number">${hymn.number}</span>
        <span class="list-search-copy">
          <strong>${escapeHtml(hymn.title)}</strong>
          ${hymn.artist ? `<small>${escapeHtml(hymn.artist)}</small>` : ""}
        </span>
        <span class="list-search-add">${added ? "✓ En el listado" : "+ Agregar"}</span>
      </button>`;
  }).join("");
}

// --- Acciones (un solo manejador para toda la pantalla de grupos) ---

function onGroupsClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target || !elements.groupsBody.contains(target)) return;
  const action = target.dataset.action;
  const code = target.dataset.code || groupScreen.code;
  const group = getGroup(code);
  const n = Number(target.dataset.n);

  switch (action) {
    case "create-group": return openCreateGroupSheet();
    case "join-group": return openJoinGroupSheet();
    case "open-group":
      groupScreen = { code, listId: null, tab: "lists" };
      renderGroups();
      window.scrollTo({ top: 0 });
      return;
    case "groups-home":
      groupScreen = { code: null, listId: null, tab: "lists" };
      renderGroups();
      return;
    case "group-tab":
      groupScreen.tab = target.dataset.tab;
      renderGroups();
      return;
    case "group-menu": return openGroupMenu(group);
    case "group-invite": return openGroupInvite(code);
    case "group-start-live": return startGroupDirecting(code);
    case "group-stop-live":
      if (confirm("¿Terminar la dirección? Cada músico se quedará en la alabanza donde va.")) stopLive();
      return;
    case "group-show-current": return showGroupCurrent(group);
    case "group-unfollow":
      if (followingGroup(code)) stopLive();
      renderGroups();
      return;
    case "group-follow": return followGroupAgain(code);
    case "group-new-list": return openGroupListForm(group, null);
    case "group-copy-list": return openCopyListSheet(group);
    case "open-group-list":
      groupScreen.listId = target.dataset.id;
      renderGroups();
      window.scrollTo({ top: 0 });
      return;
    case "group-back":
      groupScreen.listId = null;
      renderGroups();
      return;
    case "group-list-menu": return openGroupListMenu(group, groupListById(code, groupScreen.listId));
    case "group-play": {
      const list = groupViewerList(code, groupScreen.listId);
      if (list?.hymns.length) openViewer(list.hymns[0], { source: "group", listId: list.id, group: code });
      return;
    }
    case "group-direct-list": return startGroupDirecting(code, groupScreen.listId);
    case "group-open-hymn":
      openViewer(n, { source: "group", listId: groupScreen.listId, group: code });
      return;
    case "group-key": return openGroupKeySheet(group, groupScreen.listId, n);
    case "group-row-menu": return openGroupRowMenu(group, groupScreen.listId, n);
    case "group-add-hymn":
      addToGroupList(code, groupScreen.listId, n);
      return;
    case "group-member-menu": return openMemberMenu(group, target.dataset.id);
    default:
  }
}

function showGroupCurrent(group) {
  if (!group) return;
  if (directingGroup(group.code)) {
    const state = buildLiveState() || group.live?.state;
    if (currentHymn) return;
    if (state?.hymn) openViewer(state.hymn, state.listId ? { source: "group", listId: state.listId, group: group.code } : undefined);
    else showToast("Abre un listado o una alabanza para empezar a dirigir.");
    return;
  }
  if (followingGroup(group.code)) showLiveNow();
}

function openGroupKeySheet(group, listId, number) {
  const list = groupListById(group.code, listId);
  const item = list?.items.find((entry) => entry.n === number);
  const hymn = hymns.find((entry) => entry.number === number);
  if (!item || !hymn) return;
  openKeyPicker({
    hymn,
    current: groupItemShift(item),
    scopeText: "El cambio les llega a todos los del grupo.",
    onPick: (shift) => setGroupKey(group.code, listId, number, shift)
  });
}

function openGroupRowMenu(group, listId, number) {
  const list = groupListById(group.code, listId);
  const item = list?.items.find((entry) => entry.n === number);
  const hymn = hymns.find((entry) => entry.number === number);
  if (!item || !hymn) return;
  openSheet(hymn.title, (body) => {
    body.append(
      sheetAction("Ver alabanza", () => { closeSheet(); openViewer(number, { source: "group", listId, group: group.code }); }),
      ...(isSinger() ? [] : [sheetAction(`Cambiar tono (${hymnKeyLabel(hymn, groupItemShift(item))})`, () => openGroupKeySheet(group, listId, number))]),
      sheetAction(item.o ? "Editar nota" : "Agregar nota", () => openGroupNoteSheet(group, listId, number), {
        hint: item.o || "Ej.: entra solo el piano, coro 2 veces"
      }),
      sheetAction("Quitar del listado", () => {
        closeSheet();
        if (groupSend(group.code, { type: "list:remove", id: listId, n: number })) {
          list.items = list.items.filter((entry) => entry.n !== number);
          renderGroups();
        }
      }, { danger: true })
    );
  });
}

function openGroupNoteSheet(group, listId, number) {
  const list = groupListById(group.code, listId);
  const item = list?.items.find((entry) => entry.n === number);
  const hymn = hymns.find((entry) => entry.number === number);
  if (!item || !hymn) return;
  openSheet(`Nota · ${hymn.title}`, (body) => {
    const textarea = makeInput("textarea", { value: item.o || "", maxLength: 200, placeholder: "Ej.: Empieza solo el piano. Repetir el coro al final." });
    textarea.className = "sheet-textarea";
    textarea.rows = 3;
    const save = (text) => {
      if (!groupSend(group.code, { type: "list:note", id: listId, n: number, text })) return;
      if (text) item.o = text;
      else delete item.o;
      closeSheet();
      renderGroups();
    };
    body.append(textarea, sheetButtons(
      ["Guardar nota", "primary", () => save(textarea.value.trim().slice(0, 200))],
      ...(item.o ? [["Borrar nota", "danger", () => save("")]] : [])
    ));
  });
}

function openGroupListMenu(group, list) {
  if (!group || !list) return;
  openSheet(list.name, (body) => {
    body.append(
      sheetAction("Editar datos del servicio", () => openGroupListForm(group, list), { hint: "Nombre, fecha, hora y nota" }),
      ...(isAdminOf(group) && !isSinger() ? [sheetAction(directingGroup(group.code) ? "Dirigir este listado (ya estás dirigiendo)" : "Dirigir este listado", () => {
        closeSheet();
        startGroupDirecting(group.code, list.id);
      })] : []),
      sheetAction("Eliminar listado", () => {
        closeSheet();
        if (!confirm(`¿Eliminar “${list.name}” para todos los del grupo?`)) return;
        groupSend(group.code, { type: "list:delete", id: list.id });
      }, { danger: true })
    );
  });
}

function openGroupListForm(group, list) {
  if (!group) return;
  const isNew = !list;
  openSheet(isNew ? "Nuevo listado del grupo" : "Datos del servicio", (body) => {
    const date = makeInput("date", { value: list?.date ?? todayIso() });
    const time = makeInput("time", { value: list?.time || "" });
    time.step = 900;
    const autoName = (value) => autoListName({ date: value });
    const name = makeInput("text", { value: list?.name || autoName(date.value), maxLength: 80, placeholder: "Alabanzas Domingo" });
    let nameTouched = !isNew && list.name !== autoName(list.date);
    name.addEventListener("input", () => { nameTouched = Boolean(name.value.trim()); });
    date.addEventListener("change", () => { if (!nameTouched) name.value = autoName(date.value); });
    const note = makeInput("textarea", { value: list?.note || "", maxLength: 300, placeholder: "Ej.: Ensayo a las 8:30. Santa Cena al final." });
    const when = document.createElement("div");
    when.className = "list-when";
    when.append(sheetField("Fecha", date), sheetField("Hora", time));
    body.append(
      when,
      sheetField("Nombre", name),
      sheetField("Nota general (opcional)", note),
      sheetButtons([isNew ? "Crear listado" : "Guardar", "primary", () => {
        const fields = {
          name: name.value.trim() || autoName(date.value),
          date: validIsoDate(date.value),
          time: validTime(time.value),
          note: note.value.trim().slice(0, 300)
        };
        if (isNew) {
          const ref = Math.random().toString(36).slice(2, 10);
          if (!groupSend(group.code, { type: "list:create", ref, list: { ...fields, items: [] } })) return;
          groupConns.get(group.code).pendingOpen = ref;
        } else if (!groupSend(group.code, { type: "list:update", id: list.id, fields })) {
          return;
        }
        closeSheet();
      }])
    );
  });
}

function openCopyListSheet(group) {
  if (isSinger()) {
    openSheet("Enviar uno de mis listados", (body) => {
      sortedListsForDisplay().forEach((list) => {
        body.appendChild(sheetAction(displayListName(list), () => { closeSheet(); sendListToGroup(list, group); }, {
          hint: [formatListWhen(list), `${list.hymns.length} alabanzas`, list.sentTo?.[group.code] ? "ya enviado: se actualiza" : ""].filter(Boolean).join(" · ")
        }));
      });
    });
    return;
  }
  openSheet("Copiar uno de mis listados al grupo", (body) => {
    const note = document.createElement("p");
    note.className = "sheet-note";
    note.textContent = "Se copia con sus tonos y notas. Les llegará a todos los del grupo.";
    body.appendChild(note);
    sortedListsForDisplay().forEach((list) => {
      body.appendChild(sheetAction(displayListName(list), () => {
        const shared = list.hymns.filter((number) => number < CUSTOM_HYMN_START);
        const skipped = list.hymns.length - shared.length;
        const ref = Math.random().toString(36).slice(2, 10);
        const payload = {
          name: displayListName(list),
          date: list.date || "",
          time: list.time || "",
          note: list.note || "",
          items: shared.map((number) => ({
            n: number,
            k: listShift(list, number),
            ...(list.notes?.[number] ? { o: list.notes[number] } : {})
          }))
        };
        if (!groupSend(group.code, { type: "list:create", ref, list: payload })) return;
        groupConns.get(group.code).pendingOpen = ref;
        closeSheet();
        showToast(skipped
          ? `Listado copiado. ${skipped} alabanza${skipped === 1 ? "" : "s"} solo de tu teléfono no se copiaron.`
          : "Listado copiado al grupo.");
      }, { hint: [formatListWhen(list), `${list.hymns.length} alabanzas`].filter(Boolean).join(" · ") }));
    });
  });
}

function openGroupMenu(group) {
  if (!group) return;
  const admin = isAdminOf(group);
  openSheet(group.name, (body) => {
    body.append(
      ...(isSinger() ? [] : [sheetAction("Invitar músicos", () => openGroupInvite(group.code), { hint: `Código ${group.code}` })]),
      sheetAction("Cambiar mi nombre", () => openRenameSheet("Tu nombre en el grupo", group.me?.name || savedMyName(), 40, (value) => {
        if (groupSend(group.code, { type: "member:rename", name: value })) rememberMyName(value);
      }))
    );
    if (admin && !isSinger()) {
      body.appendChild(sheetAction("Cambiar el nombre del grupo", () => openRenameSheet("Nombre del grupo", group.name, 60, (value) => {
        groupSend(group.code, { type: "group:rename", name: value });
      })));
    }
    if (isOwnerOf(group)) {
      body.append(
        sheetAction("Eliminar el grupo", () => {
          closeSheet();
          if (!confirm(`¿Eliminar el grupo “${group.name}”? Se borrarán sus listados para todos.`)) return;
          if (!confirm("Esto no se puede deshacer. ¿Eliminar de verdad?")) return;
          groupSend(group.code, { type: "group:delete" });
        }, { danger: true })
      );
      if ((group.members || []).length > 1) {
        body.appendChild(sheetAction("Salir del grupo", () => {
          closeSheet();
          if (confirm(`¿Salir de “${group.name}”? El grupo no se borra: pasará a otro administrador (o a alguien al azar si no hay).`)) {
            groupSend(group.code, { type: "group:leave" });
          }
        }, { danger: true }));
      }
    } else {
      body.appendChild(sheetAction("Salir del grupo", () => {
        closeSheet();
        if (confirm(`¿Salir del grupo “${group.name}”?`)) groupSend(group.code, { type: "group:leave" });
      }, { danger: true }));
    }
  });
}

function openMemberMenu(group, memberId) {
  const member = group?.members.find((entry) => entry.id === memberId);
  if (!member) return;
  openSheet(member.name, (body) => {
    if (isOwnerOf(group)) {
      if (member.role === "admin") {
        body.appendChild(sheetAction("Quitar como administrador", () => {
          closeSheet();
          groupSend(group.code, { type: "member:role", memberId, role: "member" });
        }, { hint: "Vuelve a ser músico" }));
      } else {
        body.appendChild(sheetAction("Hacer administrador", () => {
          closeSheet();
          groupSend(group.code, { type: "member:role", memberId, role: "admin" });
        }, { hint: "Podrá crear listados, quitar alabanzas y dirigir" }));
      }
      body.appendChild(sheetAction("Quitar del grupo", () => {
        closeSheet();
        if (confirm(`¿Quitar a ${member.name} del grupo?`)) groupSend(group.code, { type: "member:remove", memberId });
      }, { danger: true }));
    }
  });
}

function openRenameSheet(title, value, maxLength, onSave) {
  openSheet(title, (body) => {
    const input = makeInput("text", { value, maxLength });
    input.className = "sheet-text-input";
    body.append(input, sheetButtons(["Guardar", "primary", () => {
      const clean = input.value.trim();
      if (!clean) return;
      onSave(clean);
      closeSheet();
    }]));
  });
}

function groupLink(code) {
  return `${PUBLIC_URL}g/${code}`;
}

function openGroupInvite(code) {
  const group = getGroup(code);
  if (!group) return;
  const link = groupLink(code);
  const message = `🎶 Únete al grupo “${group.name}” en el Himnario IBSI:\n${link}\n\nO en la app: Grupos → Unirme a un grupo → ${code}`;
  openSheet("Invitar músicos", (body) => {
    const codeBox = document.createElement("div");
    codeBox.className = "live-code";
    codeBox.innerHTML = `<small>Código del grupo</small><strong>${code}</strong><p>Que abran el Himnario → <b>Grupos</b> → <b>Unirme a un grupo</b>, o envíales el enlace.</p>`;
    const whatsapp = document.createElement("a");
    whatsapp.className = "primary";
    whatsapp.href = `https://wa.me/?text=${encodeURIComponent(message)}`;
    whatsapp.target = "_blank";
    whatsapp.rel = "noopener";
    whatsapp.textContent = "Enviar por WhatsApp";
    const buttons = sheetButtons(["Copiar enlace", "secondary-dark", async () => {
      try {
        await copyShareContent(link);
        showToast("Enlace copiado.");
      } catch {
        showToast(link);
      }
    }]);
    buttons.prepend(whatsapp);
    body.append(codeBox, buttons);
  });
}

function openCreateGroupSheet() {
  openSheet("Crear grupo", (body) => {
    const note = document.createElement("p");
    note.className = "sheet-note";
    note.textContent = "Tú serás el administrador: puedes dirigir y cambiar cualquier listado. Todos los del grupo pueden crear listados.";
    const name = makeInput("text", { maxLength: 60, placeholder: "Ej.: Alabanza IBSI" });
    const me = makeInput("text", { value: savedMyName(), maxLength: 40, placeholder: "Ej.: David" });
    let busy = false;
    body.append(note, sheetField("Nombre del grupo", name), sheetField("Tu nombre", me), sheetButtons(["Crear grupo", "primary", async () => {
      if (busy) return;
      const groupName = name.value.trim();
      const myName = me.value.trim();
      if (!groupName || !myName) {
        showToast("Escribe el nombre del grupo y tu nombre.");
        return;
      }
      busy = true;
      try {
        const response = await fetch(`${SHARED_API}/groups`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: groupName, memberName: myName, secret: deviceSecret() })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
        rememberMyName(myName);
        upsertGroup(data.code, { name: groupName, me: { role: "admin", name: myName } });
        persistGroups();
        groupScreen = { code: data.code, listId: null, tab: "lists" };
        connectGroup(data.code);
        closeSheet();
        renderGroups();
        openGroupInvite(data.code);
      } catch (error) {
        console.warn(error);
        showToast("No se pudo crear el grupo. Revisa tu internet.");
      } finally {
        busy = false;
      }
    }]));
  });
}

function openJoinGroupSheet(prefill = "") {
  openSheet("Unirme a un grupo", (body) => {
    const note = document.createElement("p");
    note.className = "sheet-note";
    note.textContent = "Escribe el código de 6 letras que te dio el administrador.";
    const code = makeInput("text", { value: prefill, maxLength: 6, placeholder: "ABC123" });
    code.className = "live-code-input";
    code.setAttribute("autocapitalize", "characters");
    code.setAttribute("autocomplete", "off");
    code.addEventListener("input", () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
    const me = makeInput("text", { value: savedMyName(), maxLength: 40, placeholder: "Ej.: Ana" });
    let busy = false;
    body.append(note, code, sheetField("Tu nombre", me), sheetButtons(["Unirme", "primary", async () => {
      if (busy) return;
      const value = code.value.trim().toUpperCase();
      const myName = me.value.trim();
      if (value.length !== 6 || !myName) {
        showToast("Escribe el código de 6 letras y tu nombre.");
        return;
      }
      if (getGroup(value)?.me) {
        closeSheet();
        groupScreen = { code: value, listId: null, tab: "lists" };
        renderGroups();
        return;
      }
      busy = true;
      try {
        const response = await fetch(`${SHARED_API}/groups/${value}`, { cache: "no-store" });
        if (response.status === 404) {
          showToast("Ese código no existe. Revísalo con el administrador.");
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const info = await response.json();
        rememberMyName(myName);
        upsertGroup(value, { name: info.name });
        connectGroup(value, { joinName: myName });
        closeSheet();
        showToast("Entrando al grupo…");
      } catch (error) {
        console.warn(error);
        showToast("No se pudo conectar. Revisa tu internet.");
      } finally {
        busy = false;
      }
    }]));
  });
}

function handleGroupHash() {
  const match = window.location.hash.match(/^#grupo=([A-Za-z0-9]{6})$/);
  if (!match) return false;
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  const code = match[1].toUpperCase();
  switchView("groups");
  if (getGroup(code)?.me) {
    groupScreen = { code, listId: null, tab: "lists" };
    renderGroups();
  } else {
    openJoinGroupSheet(code);
  }
  return true;
}

// ---------- Categorías de alabanzas ----------
//
// Cada categoría tiene palabras clave. Una alabanza entra sola si su título o su letra tiene alguna
// (también las nuevas que se publiquen después). El administrador puede agregar alguna a mano o
// sacar las que no corresponden. "ador*" incluye todas las palabras que empiezan con "ador".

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

let categories = loadCategoriesCache();
let catalogCategory = "";
const hymnSearchTextCache = new Map();
const categoryNumbersCache = new Map();

function sanitizeCategory(raw) {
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

function loadCategoriesCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.categories) || "[]");
    return Array.isArray(parsed) ? parsed.map(sanitizeCategory).filter((category) => category.id) : [];
  } catch {
    return [];
  }
}

function usingDefaultCategories() {
  return categories.length === 0;
}

// Si todavía nadie guardó categorías, se usan las sugeridas.
function activeCategories() {
  return usingDefaultCategories() ? DEFAULT_CATEGORIES : categories;
}

function invalidateCategoryCache() {
  hymnSearchTextCache.clear();
  categoryNumbersCache.clear();
}

// Título + letra sin acordes, en minúsculas, sin acentos y con un espacio entre palabras.
// Búsqueda por letra: la línea de la letra donde aparece lo buscado, para mostrarla en la tarjeta.
let lyricSnippets = new Map();

function lyricLineFor(hymn, words) {
  const lines = String(getHymnText(hymn) || "").split(/\n/);
  for (const raw of lines) {
    const line = raw.replace(/\[[^\]]*\]/g, "").replace(/\{[^}]*\}/g, "").replace(/\/\//g, "").replace(/\s+/g, " ").trim();
    if (line && normalize(line).replace(/[^a-z0-9]+/g, " ").includes(words)) return line.slice(0, 90);
  }
  return "";
}

function hymnSearchText(hymn) {
  const key = `${hymn.number}|${hymn.title}|${hymn.fixed ? "f" : ""}`;
  if (hymnSearchTextCache.has(key)) return hymnSearchTextCache.get(key);
  // Los acordes van dentro de las palabras ("TRIBUT[A]DLE"): se quitan sin dejar espacio.
  const lyrics = String(getHymnText(hymn) || "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\{[^}]*\}/g, " ");
  const text = ` ${normalize(`${hymn.title}\n${lyrics}`).replace(/[^a-z0-9]+/g, " ").trim()} `;
  hymnSearchTextCache.set(key, text);
  return text;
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

function textHasKeyword(text, keywords) {
  return keywords.some(({ term, prefix }) => text.includes(prefix ? ` ${term}` : ` ${term} `));
}

function computeCategoryNumbers(category) {
  const keywords = parseKeywords(category.keywords);
  const include = new Set(category.include);
  const exclude = new Set(category.exclude);
  const result = new Set();
  hymns.forEach((hymn) => {
    if (exclude.has(hymn.number)) return;
    if (include.has(hymn.number) || (keywords.length && textHasKeyword(hymnSearchText(hymn), keywords))) {
      result.add(hymn.number);
    }
  });
  return result;
}

function categoryNumbers(category) {
  const key = `${category.id}|${category.keywords}|${category.include.join()}|${category.exclude.join()}|${hymns.length}`;
  const cached = categoryNumbersCache.get(category.id);
  if (cached?.key === key) return cached.numbers;
  const numbers = computeCategoryNumbers(category);
  categoryNumbersCache.set(category.id, { key, numbers });
  return numbers;
}

function matchesCatalogCategory(hymn) {
  if (!catalogCategory) return true;
  const category = activeCategories().find((entry) => entry.id === catalogCategory);
  return !category || categoryNumbers(category).has(hymn.number);
}

function renderCategoryChip() {
  const category = activeCategories().find((entry) => entry.id === catalogCategory);
  if (catalogCategory && !category) catalogCategory = "";
  elements.categoryChip.classList.toggle("active", Boolean(category));
  elements.categoryChip.textContent = category ? `${category.name} ▾` : "Categorías ▾";
  elements.categoryChip.setAttribute("aria-label", category ? `Categoría: ${category.name}. Cambiar` : "Elegir una categoría");
}

function setCatalogCategory(id) {
  catalogCategory = id;
  renderCategoryChip();
  refreshCatalog();
  window.scrollTo({ top: 0 });
}

function openCategoryPicker() {
  openSheet("Categorías", (body) => {
    if (catalogCategory) {
      body.appendChild(sheetAction("Ver todas las alabanzas", () => {
        closeSheet();
        setCatalogCategory("");
      }));
    }
    activeCategories().forEach((category) => {
      const count = categoryNumbers(category).size;
      const action = sheetAction(category.name, () => {
        closeSheet();
        setCatalogCategory(category.id);
      }, { hint: `${count} alabanza${count === 1 ? "" : "s"}` });
      if (category.id === catalogCategory) action.classList.add("current");
      body.appendChild(action);
    });
    const note = document.createElement("p");
    note.className = "sheet-note";
    note.textContent = getAdminPin()
      ? "Las alabanzas entran solas según las palabras de su letra, también las nuevas."
      : "Las alabanzas entran solas según las palabras de su letra, también las nuevas. El administrador puede ajustarlas.";
    body.appendChild(note);
    if (getAdminPin()) {
      body.appendChild(sheetButtons(["Editar categorías", "secondary-dark", () => openCategoryEditorList()]));
    }
  });
}

function openCategoryEditorList() {
  openSheet("Editar categorías", (body) => {
    if (usingDefaultCategories()) {
      const note = document.createElement("p");
      note.className = "sheet-note";
      note.textContent = "Estas son las categorías sugeridas. En cuanto guardes un cambio, quedan guardadas para todos.";
      body.appendChild(note);
    }
    activeCategories().forEach((category) => {
      const count = categoryNumbers(category).size;
      body.appendChild(sheetAction(category.name, () => openCategoryForm(category), {
        hint: `${count} alabanza${count === 1 ? "" : "s"} · ${category.keywords || "sin palabras clave"}`
      }));
    });
    body.appendChild(sheetButtons(["+ Nueva categoría", "primary", () => openCategoryForm(null)]));
  });
}

function slugify(text) {
  return normalize(text).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "categoria";
}

// Guarda las sugeridas en el servidor la primera vez que el administrador cambia algo.
async function ensureCategoriesSeeded() {
  if (!usingDefaultCategories()) return true;
  for (const category of DEFAULT_CATEGORIES) {
    const saved = await callSharedApi("PUT", `/categories/${category.id}`, category);
    if (!saved) return false;
  }
  categories = DEFAULT_CATEGORIES.map((category) => ({ ...category }));
  persistCategories();
  return true;
}

function persistCategories() {
  writeSetting(STORAGE_KEYS.categories, JSON.stringify(categories));
  invalidateCategoryCache();
}

function openCategoryForm(existing) {
  const draft = existing
    ? { ...existing, include: [...existing.include], exclude: [...existing.exclude] }
    : { id: "", name: "", keywords: "", include: [], exclude: [], sort: activeCategories().length };

  openSheet(existing ? `Categoría · ${existing.name}` : "Nueva categoría", (body) => {
    const name = makeInput("text", { value: draft.name, maxLength: 40, placeholder: "Ej.: Santa Cena" });
    const keywords = makeInput("textarea", { value: draft.keywords, maxLength: 800, placeholder: "Ej.: cena, sangre, cruz, cordero, crucific*" });
    keywords.rows = 3;
    const help = document.createElement("p");
    help.className = "sheet-note";
    help.textContent = "Sepáralas con comas. Se buscan en el título y la letra. Termina una palabra en * para incluir las que empiezan así (ador* → adorar, adoro, adoramos).";

    const summary = document.createElement("p");
    summary.className = "category-summary";
    const members = document.createElement("div");
    members.className = "category-members";
    const excludedBox = document.createElement("div");
    excludedBox.className = "category-members";

    const search = makeInput("search", { placeholder: "Agregar una alabanza a mano: número o nombre" });
    search.className = "sheet-text-input";
    const results = document.createElement("div");
    results.className = "list-search-results hidden";

    const chip = (hymn, label, onClick, extraClass = "") => {
      const row = document.createElement("div");
      row.className = `category-member ${extraClass}`;
      row.innerHTML = `<span>${hymn.number}. ${escapeHtml(hymn.title)}</span>`;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", onClick);
      row.appendChild(button);
      return row;
    };

    const refresh = () => {
      draft.keywords = keywords.value;
      const numbers = computeCategoryNumbers(draft);
      const list = hymns.filter((hymn) => numbers.has(hymn.number));
      summary.textContent = `${list.length} alabanza${list.length === 1 ? "" : "s"} en esta categoría`;
      members.replaceChildren(...list.slice(0, 80).map((hymn) => chip(hymn, "Sacar", () => {
        draft.include = draft.include.filter((n) => n !== hymn.number);
        if (!draft.exclude.includes(hymn.number)) draft.exclude.push(hymn.number);
        refresh();
      }, draft.include.includes(hymn.number) ? "manual" : "")));
      if (list.length > 80) {
        const more = document.createElement("p");
        more.className = "sheet-note";
        more.textContent = `… y ${list.length - 80} más.`;
        members.appendChild(more);
      }
      const excluded = hymns.filter((hymn) => draft.exclude.includes(hymn.number));
      excludedBox.replaceChildren();
      if (excluded.length) {
        const title = document.createElement("h4");
        title.className = "category-subtitle";
        title.textContent = "Sacadas a mano";
        excludedBox.append(title, ...excluded.map((hymn) => chip(hymn, "Volver a poner", () => {
          draft.exclude = draft.exclude.filter((n) => n !== hymn.number);
          refresh();
        }, "excluded")));
      }
    };

    let timer = null;
    keywords.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 250);
    });
    search.addEventListener("input", () => {
      const query = normalize(search.value.trim());
      if (!query) {
        results.classList.add("hidden");
        results.replaceChildren();
        return;
      }
      const numbers = computeCategoryNumbers(draft);
      const matches = hymns.filter((hymn) =>
        String(hymn.number).startsWith(query) || normalize(hymn.title).includes(query)
      ).slice(0, 6);
      results.classList.remove("hidden");
      results.replaceChildren(...matches.map((hymn) => {
        const inside = numbers.has(hymn.number);
        const row = document.createElement("button");
        row.type = "button";
        row.className = `list-search-row${inside ? " added" : ""}`;
        row.disabled = inside;
        row.innerHTML = `<span class="hymn-number">${hymn.number}</span><span class="list-search-copy"><strong>${escapeHtml(hymn.title)}</strong></span><span class="list-search-add">${inside ? "✓ Ya está" : "+ Agregar"}</span>`;
        row.addEventListener("click", () => {
          draft.exclude = draft.exclude.filter((n) => n !== hymn.number);
          if (!draft.include.includes(hymn.number)) draft.include.push(hymn.number);
          search.value = "";
          results.classList.add("hidden");
          refresh();
        });
        return row;
      }));
    });

    const save = async () => {
      const cleanName = name.value.trim();
      if (!cleanName) {
        showToast("Escribe el nombre de la categoría.");
        return;
      }
      if (!(await ensureCategoriesSeeded())) return;
      const id = draft.id || `${slugify(cleanName)}-${Math.random().toString(36).slice(2, 6)}`;
      const payload = { id, name: cleanName, keywords: keywords.value.trim(), include: draft.include, exclude: draft.exclude, sort: draft.sort };
      const saved = await callSharedApi("PUT", `/categories/${id}`, payload);
      if (!saved) return;
      const index = categories.findIndex((entry) => entry.id === id);
      if (index >= 0) categories[index] = sanitizeCategory(payload);
      else categories.push(sanitizeCategory(payload));
      persistCategories();
      renderCategoryChip();
      refreshCatalog();
      closeSheet();
      showToast(`Categoría “${cleanName}” guardada para todos.`);
    };

    const remove = async () => {
      if (!confirm(`¿Borrar la categoría “${existing.name}” para todos? Las alabanzas no se borran.`)) return;
      if (!(await ensureCategoriesSeeded())) return;
      const deleted = await callSharedApi("DELETE", `/categories/${existing.id}`);
      if (!deleted) return;
      categories = categories.filter((entry) => entry.id !== existing.id);
      if (catalogCategory === existing.id) catalogCategory = "";
      persistCategories();
      renderCategoryChip();
      refreshCatalog();
      closeSheet();
      showToast("Categoría borrada.");
    };

    body.append(
      sheetField("Nombre", name),
      sheetField("Palabras clave", keywords),
      help,
      sheetButtons(
        ["Guardar para todos", "primary", save],
        ...(existing ? [["Borrar categoría", "danger", remove]] : [])
      ),
      summary,
      search,
      results,
      members,
      excludedBox
    );
    refresh();
  });
}

// ---------- Señales del director ----------
//
// El director toca una señal ("Coro", "Última vez"…) o una parte de la letra (CORO, ESTROFA 2) y a los
// músicos les aparece un aviso grande encima de la letra; con una parte, además se les mueve la pantalla.

const DIRECTOR_SIGNALS = [
  { kind: "part", label: "Estrofa" },
  { kind: "part", label: "Coro" },
  { kind: "part", label: "Pre-coro" },
  { kind: "part", label: "Puente" },
  { kind: "part", label: "Instrumental" },
  { kind: "play", label: "Repetir" },
  { kind: "play", label: "Suave" },
  { kind: "play", label: "Fuerte" },
  { kind: "play", label: "Solo voces" },
  { kind: "play", label: "Solo piano" },
  { kind: "alert", label: "Última vez" },
  { kind: "alert", label: "Final" },
  { kind: "alert", label: "Parar" },
  { kind: "alert", label: "Subir tono" },
  { kind: "alert", label: "Mírenme 👀" }
];
const SIGNAL_BIG_MS = 4000;
const SIGNAL_RECENT_MS = 10000;
let signalTimer = null;
let lastSignalId = "";

function renderSignalBar() {
  const buttons = DIRECTOR_SIGNALS.map((signal, index) =>
    `<button type="button" class="signal-chip kind-${signal.kind}" data-signal="${index}">${escapeHtml(signal.label)}</button>`
  ).join("");
  elements.signalBar.innerHTML = `${buttons}<button type="button" class="signal-chip kind-text" data-signal="text">✎ Escribir…</button>`;
}

function onSignalBarClick(event) {
  const button = event.target.closest("[data-signal]");
  if (!button) return;
  if (button.dataset.signal === "text") {
    openSignalTextSheet();
    return;
  }
  const signal = DIRECTOR_SIGNALS[Number(button.dataset.signal)];
  if (signal) sendSignal(signal);
}

function openSignalTextSheet() {
  openSheet("Mensaje para los músicos", (body) => {
    const input = makeInput("text", { maxLength: 60, placeholder: "Ej.: Coro 2 veces · Esperen la oración" });
    input.className = "sheet-text-input";
    const send = () => {
      const text = input.value.trim();
      if (!text) return;
      closeSheet();
      sendSignal({ kind: "text", label: text });
    };
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") send(); });
    body.append(input, sheetButtons(["Enviar a todos", "primary", send]));
  });
}

function sendSignal(signal) {
  if (liveSession?.role !== "director" || !currentHymn) return;
  const payload = { ...signal, hymn: currentHymn.number };
  if (!groupSend(liveSession.group, { type: "live:signal", signal: payload })) return;
  showSignal({ ...payload, at: Date.now() }, { own: true });
  if (signal.kind === "section") highlightSection(signal.section);
}

// El director toca la etiqueta de una parte de la letra (CORO, ESTROFA 2…).
// El director toca cualquier parte de un párrafo (estrofa, coro…) y lleva a todos ahí.
let lastSectionTap = { index: -1, at: 0 };

function stanzaName(stanza) {
  const label = stanza.querySelector(".cs-section")?.textContent.trim();
  if (label) return label;
  // Sin etiqueta: las primeras palabras de la letra.
  const firstLine = stanza.querySelector(".cs-line:not(.chords-only)");
  const words = (firstLine
    ? [...firstLine.querySelectorAll(".cs-lyric")].map((part) => part.textContent).join("")
    : stanza.textContent).trim();
  const short = words.replace(/\s+/g, " ").slice(0, 28);
  return `“${short}${words.length > 28 ? "…" : ""}”`;
}

function onSheetClick(event) {
  if (liveSession?.role !== "director") return;
  if (event.target.closest(".cs-tip, button, a")) return; // los consejos tienen su propio toque
  if (window.getSelection && String(window.getSelection()).length) return;
  const stanza = event.target.closest(".chord-sheet-body > .cs-stanza");
  if (!stanza) return;
  const stanzas = [...elements.transposedSheet.querySelectorAll(".chord-sheet-body > .cs-stanza")];
  const index = stanzas.indexOf(stanza);
  if (index < 0) return;
  // Evitar mandar dos veces el mismo párrafo por un doble toque.
  if (lastSectionTap.index === index && Date.now() - lastSectionTap.at < 800) return;
  lastSectionTap = { index, at: Date.now() };
  sendSignal({ kind: "section", label: stanzaName(stanza), section: index });
}

function receiveSignal(signal) {
  if (!signal || signal.id === lastSignalId) return;
  lastSignalId = signal.id;
  if (readSetting(STORAGE_KEYS.signalVibrate, "1") === "1" && navigator.vibrate) navigator.vibrate([120, 60, 120]);
  if (elements.viewer.classList.contains("hidden")) {
    showToast(`Señal del director: ${signal.label}`);
    return;
  }
  showSignal(signal);
  if (signal.kind === "section" && (!signal.hymn || signal.hymn === currentHymn?.number)) {
    jumpToSection(signal.section);
  }
}

function showSignal(signal, { own = false } = {}) {
  const banner = elements.signalBanner;
  const caption = own ? "Enviaste" : signal.kind === "section" ? "Vamos a" : "Director";
  banner.className = `signal-banner kind-${signal.kind}`;
  banner.innerHTML = `<small>${caption}</small><strong>${escapeHtml(signal.label)}</strong>`;
  banner.style.top = `${elements.pageViewport.offsetTop + 10}px`;
  clearTimeout(signalTimer);
  // Grande unos segundos y después queda pequeño en la esquina hasta la siguiente señal.
  signalTimer = setTimeout(() => banner.classList.add("mini"), own ? 1500 : SIGNAL_BIG_MS);
}

function hideSignal() {
  clearTimeout(signalTimer);
  elements.signalBanner.className = "signal-banner hidden";
}

function highlightSection(index) {
  const stanza = elements.transposedSheet.querySelectorAll(".chord-sheet-body > .cs-stanza")[index];
  if (!stanza) return null;
  stanza.classList.remove("signal-highlight");
  void stanza.offsetWidth; // reinicia la animación
  stanza.classList.add("signal-highlight");
  setTimeout(() => stanza.classList.remove("signal-highlight"), 3500);
  return stanza;
}

function jumpToSection(index) {
  const stanza = highlightSection(index);
  if (!stanza) return;
  const viewport = elements.pageViewport;
  const top = stanza.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop - 90;
  viewport.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

// Al conectarse tarde o recargar: mostrar la última señal si fue hace muy poco.
function showRecentSignal(live) {
  const signal = live?.signal;
  if (!signal || Date.now() - Number(signal.at) > SIGNAL_RECENT_MS) return;
  if (signal.hymn && signal.hymn !== live.state?.hymn) return;
  receiveSignal(signal);
}


// ---------- Botón / gesto "Atrás" ----------
//
// Cada "Atrás" del teléfono cierra lo último que se abrió (ventanita, alabanza, listado, grupo…)
// hasta llegar a Alabanzas; ahí, otro "Atrás" sale de la app.
//
// v3.22: cada nivel tiene su propia entrada en el historial (antes había una sola "guardia").
// En iPhone, al deslizar hacia atrás, Safari muestra primero una foto de la pantalla anterior
// guardada en el historial; con una sola entrada esa foto siempre era Alabanzas y se veía
// Alabanzas un momento antes de llegar al lugar correcto (por ejemplo, la lista de grupos).

let navHistoryDepth = 0; // profundidad de la entrada del historial en la que estamos
let ignoreNextPop = false;
let navSyncQueued = false;
let navPopCount = 0;
// En iPhone con la app instalada se desliza desde el borde izquierdo.
const EDGE_BACK_ENABLED = window.navigator.standalone === true;
const EDGE_WIDTH = 24;

// Cuántos niveles hay abiertos encima de Alabanzas (cada "Atrás" quita uno).
function navDepth() {
  let depth = 0;
  if (!elements.catalogView.classList.contains("active")) depth += 1;
  if (elements.groupsView.classList.contains("active")) {
    if (groupScreen.code) depth += 1;
    if (groupScreen.code && groupScreen.listId) depth += 1;
  }
  if (elements.setlistView.classList.contains("active") && listDetailOpen) depth += 1;
  if (!elements.viewer.classList.contains("hidden")) depth += 1;
  if (!elements.sharedListModal.classList.contains("hidden")) depth += 1;
  if (!elements.importerModal.classList.contains("hidden")) depth += 1;
  if (isSheetOpen()) depth += 1;
  if (document.querySelector("#tipSheet")) depth += 1;
  return depth;
}

function isAtRoot() {
  return navDepth() === 0;
}

function scheduleNavSync() {
  if (navSyncQueued) return;
  navSyncQueued = true;
  queueMicrotask(() => {
    navSyncQueued = false;
    syncNavGuard();
  });
}

function syncNavGuard() {
  const depth = navDepth();
  if (depth > navHistoryDepth) {
    // Se abrió algo: una entrada por cada nivel nuevo (así la "foto" de iPhone es la correcta).
    while (navHistoryDepth < depth) {
      navHistoryDepth += 1;
      history.pushState({ ibsiNav: true, ibsiDepth: navHistoryDepth }, "");
    }
  } else if (depth < navHistoryDepth) {
    // Se cerró con los botones de la app: quitar las entradas sobrantes sin salir de la app.
    const steps = depth - navHistoryDepth;
    navHistoryDepth = depth;
    ignoreNextPop = true;
    history.go(steps);
  }
}

function goBackOneLevel() {
  if (document.querySelector("#tipSheet")) return closeTipSheet();
  if (isSheetOpen()) return closeSheet();
  if (!elements.importerModal.classList.contains("hidden")) return closeImporter();
  if (!elements.sharedListModal.classList.contains("hidden")) return closeSharedListModal(true);
  if (!elements.viewer.classList.contains("hidden")) return closeViewer();
  if (elements.groupsView.classList.contains("active")) {
    if (groupScreen.listId) {
      groupScreen.listId = null;
      return renderGroups();
    }
    if (groupScreen.code) {
      groupScreen = { code: null, listId: null, tab: "lists" };
      return renderGroups();
    }
  }
  if (elements.setlistView.classList.contains("active") && listDetailOpen) return closeListDetail();
  if (!elements.homeView.classList.contains("active")) return switchView("home");
  return undefined;
}

function onNavPopState(event) {
  navPopCount += 1;
  const target = Number(event.state?.ibsiDepth) || 0;
  if (ignoreNextPop) {
    ignoreNextPop = false;
    navHistoryDepth = target;
    return;
  }
  navHistoryDepth = target;
  // Cerrar niveles hasta llegar al de la entrada a la que se volvió (normalmente uno).
  for (let guard = 0; guard < 12 && navDepth() > target; guard += 1) {
    const before = navDepth();
    goBackOneLevel();
    if (navDepth() >= before) break;
  }
  syncNavGuard();
}

function setupNavHistory() {
  history.replaceState({ ...(history.state || {}), ibsiNav: true, ibsiDepth: 0 }, "");
  navHistoryDepth = 0;
  window.addEventListener("popstate", onNavPopState);
}

function setupEdgeBack() {
  if (!EDGE_BACK_ENABLED) return;
  let start = null;
  document.addEventListener("touchstart", (event) => {
    const touch = event.touches[0];
    start = event.touches.length === 1 && touch.clientX < EDGE_WIDTH
      ? { x: touch.clientX, y: touch.clientY, pops: navPopCount }
      : null;
  }, { passive: true });
  document.addEventListener("touchend", (event) => {
    if (!start) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    const pops = start.pops;
    start = null;
    if (dx <= 70 || dy >= 60 || navHistoryDepth === 0) return;
    // Si el propio iPhone ya hizo "Atrás" con el mismo gesto, no hacerlo otra vez.
    setTimeout(() => {
      if (navPopCount === pops) history.back();
    }, 350);
  }, { passive: true });
}


// ---------- Pantalla siempre encendida ----------
//
// Mientras hay una alabanza abierta, el teléfono no se apaga solo. Al cerrarla, vuelve a lo normal.
// El sistema suelta el bloqueo cuando la app pasa a segundo plano; al volver se pide otra vez.
let screenWakeLock = null;

function keepAwakeEnabled() {
  return readSetting(STORAGE_KEYS.keepAwake, "1") === "1";
}

async function requestScreenAwake() {
  if (!("wakeLock" in navigator) || !keepAwakeEnabled()) return;
  if (elements.viewer.classList.contains("hidden") || document.visibilityState !== "visible") return;
  if (screenWakeLock && !screenWakeLock.released) return;
  try {
    screenWakeLock = await navigator.wakeLock.request("screen");
    screenWakeLock.addEventListener("release", () => { screenWakeLock = null; });
  } catch {
    screenWakeLock = null; // batería baja o el navegador no lo permite: la app sigue normal
  }
}

function releaseScreenAwake() {
  const lock = screenWakeLock;
  screenWakeLock = null;
  lock?.release().catch(() => {});
}


// ---------- Músico o Cantante (v3.22) ----------
//
// No hay cuentas: la primera vez que se abre la app cada día se elige cómo se va a usar.
//  - Músico: todo como siempre (acordes, tonos, dirigir).
//  - Cantante: solo la letra, sus listados y "Enviar a músicos". En un grupo ve solo los listados
//    que él envió, y no sigue al director.
let appRole = "musico";

function readRoleChoice() {
  try {
    const saved = JSON.parse(readSetting(STORAGE_KEYS.role, "null"));
    if (saved && (saved.role === "musico" || saved.role === "cantante")) return saved;
  } catch { /* sin elegir */ }
  return null;
}

function isSinger() {
  return appRole === "cantante";
}

function applyRole(role, { save = true } = {}) {
  const changed = role !== appRole;
  appRole = role === "cantante" ? "cantante" : "musico";
  if (save) writeSetting(STORAGE_KEYS.role, JSON.stringify({ role: appRole, day: todayIso() }));
  document.body.classList.toggle("singer-mode", isSinger());
  updateRoleUi();
  if (!changed) return;
  // El cantante no sigue al director.
  if (isSinger() && liveSession) {
    if (liveSession.role === "director") stopLive({ silent: true });
    else endLiveLocally("");
  }
  // Volver a entrar a los grupos para que el servidor sepa si estás como músico o cantante.
  groupsState.forEach((group) => {
    disconnectGroup(group.code);
    connectGroup(group.code);
  });
  if (currentHymn) renderTransposedSheet();
  renderGroups();
  if (elements.setlistView.classList.contains("active")) renderListManager();
}

function updateRoleUi() {
  const singer = isSinger();
  elements.roleChip.textContent = singer ? "🎤 Cantante" : "🎸 Músico";
  elements.roleChip.setAttribute("aria-label", `Estás como ${singer ? "cantante" : "músico"}. Cambiar`);
  elements.roleSettingText.textContent = singer
    ? "Cantante: solo la letra, tus listados y enviarlos a los músicos."
    : "Músico: letra con acordes, tonos y dirigir.";
}

function showRolePicker({ firstOfDay = false } = {}) {
  document.querySelector("#rolePicker")?.remove();
  const overlay = document.createElement("div");
  overlay.id = "rolePicker";
  overlay.className = "role-picker";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "¿Cómo vas a usar el himnario hoy?");
  overlay.innerHTML = `
    <div class="role-picker-card">
      <img src="assets/icons/icon-192.png" alt="" width="56" height="56">
      <h2>${firstOfDay ? "¡Bienvenido!" : "Cambiar modo"}</h2>
      <p>¿Cómo vas a usar el himnario hoy?</p>
      <button type="button" class="role-option${appRole === "musico" ? " current" : ""}" data-role="musico">
        <span class="role-icon" aria-hidden="true">🎸</span>
        <span><strong>Músico</strong><small>Letra con acordes, cambiar tono y dirigir.</small></span>
      </button>
      <button type="button" class="role-option${appRole === "cantante" ? " current" : ""}" data-role="cantante">
        <span class="role-icon" aria-hidden="true">🎤</span>
        <span><strong>Cantante</strong><small>Solo la letra, tus listados y enviarlos a los músicos.</small></span>
      </button>
      <p class="role-picker-note">Mañana te lo vuelve a preguntar. Puedes cambiarlo cuando quieras arriba o en Ajustes.</p>
    </div>`;
  overlay.addEventListener("click", (event) => {
    const option = event.target.closest("[data-role]");
    if (!option) return;
    overlay.remove();
    applyRole(option.dataset.role);
    showToast(isSinger() ? "Modo cantante: verás solo la letra." : "Modo músico: letra con acordes.");
  });
  document.body.appendChild(overlay);
  overlay.querySelector(".role-option.current, .role-option")?.focus({ preventScroll: true });
}

// Al abrir (o al volver a la app otro día): preguntar si todavía no se eligió hoy.
function checkRoleForToday() {
  const saved = readRoleChoice();
  if (saved && saved.role !== appRole) {
    if (groupConns.size) applyRole(saved.role, { save: false });
    else {
      // Al abrir la app: todavía no hay conexiones, basta con poner el modo.
      appRole = saved.role;
      document.body.classList.toggle("singer-mode", isSinger());
    }
  }
  updateRoleUi();
  if (!saved || saved.day !== todayIso()) {
    if (!document.querySelector("#rolePicker")) showRolePicker({ firstOfDay: true });
  }
}

// Solo letra: se quitan los acordes del texto (y las líneas que solo tenían acordes).
function lyricsOnly(source) {
  return String(source)
    .split("\n")
    .map((line) => {
      if (!line.includes("[")) return line;
      const stripped = line.replace(/\[[^\]]*\]/g, "").replace(/\s{2,}/g, " ");
      return stripped.trim() ? stripped : null;
    })
    .filter((line) => line !== null)
    .join("\n");
}

function canManageGroupList(group, list) {
  return isAdminOf(group) || Boolean(list && list.by && list.by === group?.me?.id);
}

// "Enviar a músicos": manda un listado personal al grupo. Si ya se había enviado, lo actualiza.
function openSendToMusicians(list) {
  if (!list) return;
  if (!list.hymns.length) return showToast("Agrega alabanzas al listado antes de enviarlo.");
  if (!groupsState.length) {
    showToast("Primero únete al grupo de tus músicos en la pestaña Grupos.");
    return;
  }
  if (groupsState.length === 1) return sendListToGroup(list, groupsState[0]);
  openSheet("Enviar a los músicos de…", (body) => {
    groupsState.forEach((group) => {
      body.appendChild(sheetAction(group.name, () => { closeSheet(); sendListToGroup(list, group); }, {
        hint: list.sentTo?.[group.code] ? "Ya lo enviaste: se actualizará" : `Código ${group.code}`
      }));
    });
  });
}

function sendListToGroup(list, group) {
  const shared = list.hymns.filter((number) => number < CUSTOM_HYMN_START);
  const skipped = list.hymns.length - shared.length;
  const fields = {
    name: displayListName(list),
    date: list.date || "",
    time: list.time || "",
    note: list.note || ""
  };
  const items = shared.map((number) => ({ n: number, ...(list.notes?.[number] ? { o: list.notes[number] } : {}) }));
  const existing = list.sentTo?.[group.code];
  const stillThere = existing && group.lists.some((entry) => entry.id === existing);
  let ok;
  if (stillThere) {
    ok = groupSend(group.code, { type: "list:update", id: existing, fields, items });
  } else {
    const ref = Math.random().toString(36).slice(2, 10);
    ok = groupSend(group.code, { type: "list:create", ref, list: { ...fields, items } });
    if (ok) {
      const conn = groupConns.get(group.code);
      conn.pendingSend = conn.pendingSend || {};
      conn.pendingSend[ref] = list.id;
    }
  }
  if (!ok) return;
  const extra = skipped ? ` (${skipped} solo de tu teléfono no se enviaron)` : "";
  showToast(stillThere ? `Listado actualizado para los músicos de “${group.name}”${extra}.` : `Listado enviado a los músicos de “${group.name}”${extra}.`);
}

function rememberSentList(code, ref, groupListId) {
  const conn = groupConns.get(code);
  const localId = conn?.pendingSend?.[ref];
  if (!localId) return;
  delete conn.pendingSend[ref];
  const list = savedLists.find((entry) => entry.id === localId);
  if (!list) return;
  list.sentTo = { ...(list.sentTo || {}), [code]: groupListId };
  persistLists();
}

async function init() {
  persistLists();
  wireEvents();
  updateAdminUi();
  updateConnectionState();

  try {
    const [hymnResponse, textResponse] = await Promise.all([
      fetch(`hymns.json?v=${APP_VERSION}`),
      fetch(`alabanzas.json?v=${APP_VERSION}`)
    ]);

    if (!hymnResponse.ok || !textResponse.ok) {
      throw new Error("No se pudo leer el catálogo.");
    }

    originalHymns = await hymnResponse.json();
    hymns = [...originalHymns];
    hymnTexts = await textResponse.json();
    await refreshSharedSongs({ timeoutMs: 4000 });
    mergeCustomHymnsIntoCatalog();
    cleanSavedListsAgainstCatalog();
    renderCatalog(hymns);
    renderListManager();
    renderHome();

    // El modo director ahora vive solo en los grupos (se limpia lo que quedó de la versión anterior).
    try { localStorage.removeItem(STORAGE_KEYS.live); } catch { /* nada */ }
    renderLiveUi();

    checkRoleForToday();
    connectAllGroups();
    renderGroups();
    handleGroupHash();

    if (/^#migrar=/.test(window.location.hash)) await receiveMigration();
    showMoveBannerIfOldAddress();

    const receivedSongs = /^#songs=/.test(window.location.hash);
    const sharedPayload = receivedSongs ? null : await parseSharedListFromHash();
    if (receivedSongs) {
      await receiveSharedSongs();
    } else if (sharedPayload) {
      sharedList = sharedPayload;
      renderSharedListModal();
      openSharedListModal();
    } else {
      const requestedHymn = Number(new URLSearchParams(window.location.search).get("hymn"));
      if (Number.isInteger(requestedHymn) && hymns.some((item) => item.number === requestedHymn)) {
        openViewer(requestedHymn);
      }
    }
  } catch (error) {
    console.error(error);
    showToast("No se pudieron cargar las alabanzas. Actualiza la página.");
  }

  registerServiceWorker();
  showIosInstallHintWhenNeeded();
}

function wireEvents() {
  elements.searchInput.addEventListener("input", () => {
    const query = normalize(elements.searchInput.value.trim());
    // Para la letra: sin signos ni espacios dobles ("cristo, mi" → "cristo mi").
    const words = query.replace(/[^a-z0-9]+/g, " ").trim();
    lyricSnippets = new Map();
    const byTitle = [];
    const byLyrics = [];
    for (const hymn of hymns) {
      if (!matchesCatalogFilter(hymn)) continue;
      if (
        String(hymn.number).includes(query) ||
        normalize(hymn.title).includes(query) ||
        normalize(hymn.artist || "").includes(query) ||
        normalize(hymn.author || "").includes(query)
      ) {
        byTitle.push(hymn);
      } else if (words.length >= 3 && hymnSearchText(hymn).includes(words)) {
        // También se encuentra por lo que dice la letra (desde 3 letras).
        byLyrics.push(hymn);
        lyricSnippets.set(hymn.number, lyricLineFor(hymn, words));
      }
    }
    // Primero las que coinciden por número o nombre, después las que lo dicen en la letra.
    renderCatalog([...byTitle, ...byLyrics]);
  });

  elements.categoryChip.addEventListener("click", openCategoryPicker);
  setupNavHistory();
  setupEdgeBack();
  renderSignalBar();
  elements.signalBar.addEventListener("click", onSignalBarClick);
  elements.transposedSheet.addEventListener("click", onSheetClick);
  elements.signalBanner.addEventListener("click", () => elements.signalBanner.classList.toggle("mini"));
  elements.roleChip.addEventListener("click", () => showRolePicker());
  elements.roleSettingButton.addEventListener("click", () => showRolePicker());
  elements.keepAwakeToggle.checked = keepAwakeEnabled();
  elements.keepAwakeToggle.addEventListener("change", () => {
    writeSetting(STORAGE_KEYS.keepAwake, elements.keepAwakeToggle.checked ? "1" : "0");
    if (elements.keepAwakeToggle.checked) requestScreenAwake();
    else releaseScreenAwake();
  });
  elements.signalVibrateToggle.checked = readSetting(STORAGE_KEYS.signalVibrate, "1") === "1";
  elements.signalVibrateToggle.addEventListener("change", () => {
    writeSetting(STORAGE_KEYS.signalVibrate, elements.signalVibrateToggle.checked ? "1" : "0");
  });
  renderCategoryChip();

  elements.catalogFilters.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-filter]");
    if (!chip) return;
    catalogFilter = chip.dataset.filter;
    elements.catalogFilters.querySelectorAll("[data-filter]").forEach((item) => {
      item.classList.toggle("active", item === chip);
      item.setAttribute("aria-pressed", String(item === chip));
    });
    refreshCatalog();
  });

  elements.themeSwitch.addEventListener("click", (event) => {
    const button = event.target.closest("[data-theme-choice]");
    if (button) setTheme(button.dataset.themeChoice);
  });
  updateThemeSwitch();

  elements.tabs.forEach((tab) => {
    tab.addEventListener("click", () => switchView(tab.dataset.view));
  });
  elements.homeView.addEventListener("click", onHomeClick);
  elements.homeSearch.addEventListener("click", () => {
    switchView("catalog");
    elements.searchInput.focus();
  });

  elements.createListButton.addEventListener("click", createNewList);
  elements.createFirstListButton.addEventListener("click", createNewList);
  elements.newListFab.addEventListener("click", createNewList);
  elements.backToListsButton.addEventListener("click", closeListDetail);
  elements.listMenuButton.addEventListener("click", openListMenu);
  elements.playListButton.addEventListener("click", playActiveList);
  elements.liveBarAction.addEventListener("click", () => {
    if (liveSession?.role === "director") openLiveInvite();
    else showLiveNow();
  });
  elements.liveBarStop.addEventListener("click", confirmStopLive);
  elements.viewerLiveChip.addEventListener("click", openLiveMenu);
  elements.groupsBody.addEventListener("click", onGroupsClick);
  elements.actionSheetClose.addEventListener("click", closeSheet);
  elements.actionSheet.addEventListener("click", (event) => {
    // El mismo toque que abrió la hoja no debe cerrarla (algunos teléfonos repiten el clic).
    if (event.target === elements.actionSheet && Date.now() - sheetOpenedAt > 400) closeSheet();
  });
  elements.listsFilter.addEventListener("click", (event) => {
    const button = event.target.closest("[data-list-filter]");
    if (!button) return;
    listFilter = button.dataset.listFilter;
    elements.listsFilter.querySelectorAll("[data-list-filter]").forEach((item) => {
      item.classList.toggle("active", item === button);
      item.setAttribute("aria-checked", String(item === button));
    });
    renderSavedListsGrid();
  });
  elements.setlistNote.addEventListener("input", () => {
    const activeList = getActiveList();
    if (!activeList) return;
    activeList.note = elements.setlistNote.value.slice(0, 300);
    activeList.updatedAt = Date.now();
    persistLists();
    renderActiveListNote(activeList);
    elements.saveStatus.textContent = "Cambios guardados.";
  });
  elements.deleteListButton.addEventListener("click", deleteActiveList);
  elements.shareListButton.addEventListener("click", shareActiveList);

  elements.setlistDate.addEventListener("change", () => updateActiveListWhen());
  elements.setlistTime.addEventListener("change", () => updateActiveListWhen());
  elements.listSearchInput.addEventListener("input", renderListSearch);
  elements.listSearchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      elements.listSearchInput.value = "";
      renderListSearch();
    }
  });

  elements.setlistName.addEventListener("input", () => {
    const activeList = getActiveList();
    if (!activeList) return;

    activeList.name = elements.setlistName.value;
    // Si escribe su propio nombre, ya no se cambia solo con la fecha.
    activeList.autoName = !elements.setlistName.value.trim() || elements.setlistName.value === autoListName(activeList);
    activeList.updatedAt = Date.now();
    persistLists();
    elements.activeListTitle.textContent = displayListName(activeList);
    elements.saveStatus.textContent = "Cambios guardados automáticamente.";
    renderSavedListsGrid();
    updateViewerAddButton();
  });

  elements.setlistName.addEventListener("blur", () => {
    const activeList = getActiveList();
    if (!activeList) return;

    if (!activeList.name.trim()) {
      activeList.autoName = true;
      activeList.name = autoListName(activeList);
      elements.setlistName.value = activeList.name;
      elements.activeListTitle.textContent = activeList.name;
      persistLists();
      renderSavedListsGrid();
    }
  });

  elements.clearSetlistButton.addEventListener("click", () => {
    const activeList = getActiveList();
    if (!activeList || activeList.hymns.length === 0) return;
    if (!confirm(`¿Deseas vaciar el listado “${displayListName(activeList)}”?`)) return;

    activeList.hymns = [];
    activeList.updatedAt = Date.now();
    persistLists();
    renderListManager();
    showToast("Listado vaciado.");
  });

  elements.closeViewer.addEventListener("click", closeViewer);

  elements.viewerAddButton.addEventListener("click", () => {
    if (!currentHymn) return;

    if (!getActiveList()) {
      closeViewer();
      switchView("setlist");
      showToast("Primero crea un listado para agregar esta alabanza.");
      elements.createListButton.focus();
      return;
    }

    addToActiveList(currentHymn.number);
  });

  elements.transposeDown.addEventListener("click", () => changeTranspose(-1));
  elements.transposeUp.addEventListener("click", () => changeTranspose(1));
  elements.transposeReset.addEventListener("click", () => setTranspose(0));

  elements.fontSmaller.addEventListener("click", () => changeFontScale(-0.1));
  elements.fontLarger.addEventListener("click", () => changeFontScale(0.1));
  elements.viewModeButton.addEventListener("click", () => {
    viewMode = viewMode === "pdf" ? "texto" : "pdf";
    writeSetting(STORAGE_KEYS.viewMode, viewMode);
    renderTransposedSheet();
  });
  elements.tipsButton.addEventListener("click", toggleTips);
  elements.editHymnButton.addEventListener("click", () => {
    if (currentHymn && (currentHymn.custom || getAdminPin())) openImporter(currentHymn.number);
  });
  elements.sectionButtons.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-section]");
    if (!button) return;
    markSection(button.dataset.section);
  });

  elements.openImporterButton.addEventListener("click", () => openImporter());
  elements.closeImporterButton.addEventListener("click", closeImporter);
  [elements.importText, elements.importKey].forEach((input) => {
    input.addEventListener("input", () => {
      clearImportError();
      renderImportPreview();
    });
  });
  [elements.importTitle, elements.importArtist].forEach((input) => {
    input.addEventListener("input", clearImportError);
  });
  elements.importText.addEventListener("paste", () => {
    setTimeout(autofillImportFields, 0);
  });
  elements.importTransposeDown.addEventListener("click", () => {
    importerState.previewShift -= 1;
    renderImportPreview();
  });
  elements.importTransposeUp.addEventListener("click", () => {
    importerState.previewShift += 1;
    renderImportPreview();
  });
  elements.saveLocalButton.addEventListener("click", saveImportedHymn);
  elements.publishButton.addEventListener("click", () => {
    // Sin clave de administrador, el botón manda la alabanza al desarrollador para que la revise.
    if (importerSends()) sendImportedHymnToDeveloper();
    else publishImportedHymn();
  });
  elements.suggestionsButton.addEventListener("click", openSuggestions);
  elements.adminButton.addEventListener("click", async () => {
    if (getAdminPin()) {
      if (confirm("¿Salir del modo administrador en este dispositivo?")) {
        forgetAdminPin();
        showToast("Saliste del modo administrador.");
      }
      return;
    }
    if (await ensureAdminPin()) showToast("Modo administrador activado en este dispositivo.");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (readRoleChoice()?.day !== todayIso()) checkRoleForToday();
    requestScreenAwake();
    reconnectGroupsIfNeeded();
    if (hymns.length) refreshSharedSongsAndRender();
  });
  elements.deleteCustomHymnButton.addEventListener("click", deleteCustomHymn);
  elements.sendCustomHymnsButton.addEventListener("click", sendCustomHymns);
  elements.restoreHiddenButton.addEventListener("click", restoreHiddenHymns);

  elements.previousHymnButton.addEventListener("click", () => navigateSetlist(-1));
  elements.nextHymnButton.addEventListener("click", () => navigateSetlist(1));

  elements.pageViewport.addEventListener("touchstart", (event) => {
    if (event.touches.length >= 2) {
      startPinch(event);
      swipeStart = null;
      return;
    }
    const touch = event.changedTouches[0];
    swipeStart = pinchState ? null : { x: touch.clientX, y: touch.clientY };
  }, { passive: true });

  // Pellizcar con dos dedos para acercar o alejar (teléfono y tablet).
  elements.pageViewport.addEventListener("touchmove", (event) => {
    if (!pinchState || event.touches.length < 2) return;
    event.preventDefault();
    movePinch(event);
  }, { passive: false });

  elements.pageViewport.addEventListener("touchend", (event) => {
    if (pinchState) {
      if (event.touches.length < 2) endPinch();
      swipeStart = null;
      return;
    }
  }, { passive: true });
  elements.pageViewport.addEventListener("touchcancel", () => {
    if (pinchState) endPinch();
  }, { passive: true });
  // Safari (iPhone) tiene su propio zoom de página: se desactiva dentro del visor.
  ["gesturestart", "gesturechange"].forEach((type) => {
    elements.pageViewport.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  });

  elements.pageViewport.addEventListener("touchend", (event) => {
    if (!swipeStart || !isViewerListContext()) return;
    if (EDGE_BACK_ENABLED && swipeStart.x < EDGE_WIDTH) {
      swipeStart = null;
      return;
    }
    // Si la página está ampliada y se puede mover a los lados, deslizar no cambia de alabanza.
    if (elements.pageViewport.scrollWidth > elements.pageViewport.clientWidth + 4) {
      swipeStart = null;
      return;
    }

    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - swipeStart.x;
    const deltaY = touch.clientY - swipeStart.y;
    swipeStart = null;

    if (Math.abs(deltaX) < 70 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.4) return;
    navigateSetlist(deltaX < 0 ? 1 : -1);
  }, { passive: true });

  elements.closeSharedListButton.addEventListener("click", () => closeSharedListModal(true));
  elements.openSharedListButton.addEventListener("click", () => {
    if (!sharedList || sharedList.hymns.length === 0) return;
    closeSharedListModal(false);
    reopenSharedModalAfterViewer = true;
    openViewer(sharedList.hymns[0], { source: "shared", listId: sharedList.id });
  });
  elements.saveSharedListButton.addEventListener("click", importSharedList);

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const body = elements.transposedSheet.querySelector(".chord-sheet-body");
      if (body && !elements.viewer.classList.contains("hidden")) layoutSheet(body);
      const preview = elements.importPreview.querySelector(".chord-sheet-body");
      if (preview && !elements.importerModal.classList.contains("hidden")) ChordPro.fitChords(preview);
    }, 120);
  });

  window.addEventListener("online", () => {
    updateConnectionState();
    reconnectGroupsIfNeeded();
    if (hymns.length) refreshSharedSongsAndRender();
  });
  window.addEventListener("offline", updateConnectionState);

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    elements.installButton.classList.remove("hidden");
  });

  elements.installButton.addEventListener("click", installApp);

  elements.updateButton.addEventListener("click", () => {
    if (waitingServiceWorker) {
      waitingServiceWorker.postMessage({ type: "SKIP_WAITING" });
    } else {
      window.location.reload();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (isSheetOpen()) {
      if (event.key === "Escape") closeSheet();
      return;
    }

    if (!elements.importerModal.classList.contains("hidden")) {
      if (event.key === "Escape") closeImporter();
      return;
    }

    if (!elements.sharedListModal.classList.contains("hidden") && event.key === "Escape") {
      closeSharedListModal(true);
      return;
    }

    if (elements.viewer.classList.contains("hidden")) return;

    if (event.key === "Escape") closeViewer();
    if (isViewerListContext() && event.key === "ArrowLeft") navigateSetlist(-1);
    if (isViewerListContext() && event.key === "ArrowRight") navigateSetlist(1);
  });
}

function cleanSavedListsAgainstCatalog() {
  const validNumbers = new Set(hymns.map((hymn) => hymn.number));
  let changed = false;
  // Sin conexión no sabemos qué alabanzas publicadas existen: no se quitan de los listados.
  const keep = (number) =>
    validNumbers.has(number) ||
    (!sharedSongsFromServer && number >= SHARED_FIRST_NUMBER && number < CUSTOM_HYMN_START);

  savedLists.forEach((list) => {
    const cleaned = list.hymns.filter(keep);
    if (cleaned.length !== list.hymns.length) {
      list.hymns = cleaned;
      list.updatedAt = Date.now();
      changed = true;
    }
  });

  if (changed) persistLists();
}

function renderCatalog(allItems) {
  const items = allItems.filter((hymn) => !isHidden(hymn.number));
  const visibleTotal = hymns.filter((hymn) => !isHidden(hymn.number)).length;
  elements.hymnGrid.innerHTML = "";
  elements.emptySearch.classList.toggle("hidden", items.length > 0);
  elements.catalogCount.textContent = items.length === visibleTotal
    ? `${visibleTotal} alabanzas`
    : `${items.length} resultado${items.length === 1 ? "" : "s"}`;
  renderCatalogTools();

  const fragment = document.createDocumentFragment();

  for (const hymn of items) {
    const card = document.createElement("article");
    card.className = "hymn-card";
    if (hymn.custom) card.classList.add("custom");
    card.innerHTML = `
      <span class="hymn-number">${hymn.custom ? "P" : hymn.number}</span>
      <div class="hymn-card-copy">
        <h3>${escapeHtml(hymn.title)}</h3>
        ${hymn.artist || hymn.custom
          ? `<p>${escapeHtml([hymn.artist, hymn.custom ? "Agregada en este dispositivo" : ""].filter(Boolean).join(" · "))}</p>`
          : ""}
        ${lyricSnippets.get(hymn.number) ? `<p class="lyric-snippet">“${escapeHtml(lyricSnippets.get(hymn.number))}”</p>` : ""}
      </div>
      ${canDelete(hymn)
        ? `<button class="card-delete" type="button" aria-label="Eliminar ${escapeHtml(hymn.title)}" title="Eliminar">
             <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>
           </button>`
        : ""}
      <button class="card-open" type="button" aria-label="Abrir ${escapeHtml(hymn.title)}">›</button>
    `;

    // Toda la tarjeta abre la alabanza (no solo la flecha).
    card.addEventListener("click", () => openViewer(hymn.number));
    card.querySelector(".card-delete")?.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteHymnFromCatalog(hymn);
    });
    card.addEventListener("dblclick", () => {
      if (getActiveList()) addToActiveList(hymn.number);
    });
    fragment.appendChild(card);
  }

  elements.hymnGrid.appendChild(fragment);
}

function renderListManager() {
  renderSavedListsGrid();
  renderActiveList();

  const count = savedLists.length;
  elements.setlistCount.textContent = String(count);
  elements.listLimitText.textContent = count === 0
    ? "No tienes listados guardados."
    : `${count} de ${MAX_LISTS} listados guardados.`;
  elements.createListButton.disabled = count >= MAX_LISTS;
  elements.createListButton.textContent = count >= MAX_LISTS
    ? "Límite alcanzado"
    : "Nuevo listado";
  elements.noListsState.classList.toggle("hidden", count > 0);
  elements.savedListsGrid.classList.toggle("hidden", count === 0);
  elements.listsFilter.classList.toggle("hidden", count === 0);
  elements.newListFab.classList.toggle("hidden", count >= MAX_LISTS);

  const showDetail = listDetailOpen && Boolean(getActiveList());
  if (!showDetail) listDetailOpen = false;
  elements.listsOverview.classList.toggle("hidden", showDetail);
  elements.activeListEditor.classList.toggle("hidden", !showDetail);
  renderListStats();
  renderLiveUi();
}

function renderSavedListsGrid() {
  elements.savedListsGrid.innerHTML = "";
  const fragment = document.createDocumentFragment();

  const visible = sortedListsForDisplay().filter((list) => (listFilter === "past" ? isPastList(list) : !isPastList(list)));

  visible.forEach((list) => {
    const button = document.createElement("button");
    button.type = "button";
    const past = isPastList(list);
    button.className = `saved-list-card${past ? " past" : ""}`;
    const time = list.time ? formatTime12(list.time) : "";
    const count = `${list.hymns.length} alabanza${list.hymns.length === 1 ? "" : "s"}`;
    const titles = list.hymns
      .map((number) => hymns.find((item) => item.number === number)?.title)
      .filter(Boolean)
      .slice(0, 3)
      .join(" · ");
    button.innerHTML = `
      ${listCardTile(list)}
      <span class="saved-list-copy">
        <strong>${escapeHtml(displayListName(list))}</strong>
        <small class="list-when-label">${escapeHtml([time, count].filter(Boolean).join(" · "))}</small>
        ${titles ? `<span class="saved-list-preview">${escapeHtml(titles)}</span>` : ""}
      </span>
      <span class="chevron" aria-hidden="true">›</span>
    `;
    button.addEventListener("click", () => openListDetail(list.id));
    fragment.appendChild(button);
  });

  elements.savedListsGrid.appendChild(fragment);
  const nothing = savedLists.length > 0 && visible.length === 0;
  elements.listsFilterEmpty.classList.toggle("hidden", !nothing);
  elements.listsFilterEmpty.textContent = listFilter === "past"
    ? "Todavía no hay listados de fechas pasadas."
    : "No hay servicios próximos. Toca “+ Nuevo” para crear uno.";
}

function renderActiveList() {
  const activeList = getActiveList();

  if (!activeList) {
    elements.activeListEditor.classList.add("hidden");
    elements.setlistItems.innerHTML = "";
    return;
  }

  elements.activeListTitle.textContent = displayListName(activeList);
  elements.activeListWhen.textContent = formatListWhen(activeList) || "Sin fecha";
  elements.activeListCount.textContent = String(activeList.hymns.length);
  elements.setlistName.value = activeList.name;
  elements.setlistDate.value = activeList.date || "";
  elements.setlistTime.value = activeList.time || "";
  if (document.activeElement !== elements.setlistNote) elements.setlistNote.value = activeList.note || "";
  renderActiveListNote(activeList);
  elements.saveStatus.textContent = "Guardado en este teléfono.";
  renderListSearch();
  elements.setlistItems.innerHTML = "";
  elements.emptySetlist.classList.toggle("hidden", activeList.hymns.length > 0);
  elements.clearSetlistButton.classList.toggle("hidden", activeList.hymns.length === 0);
  elements.shareListButton.disabled = activeList.hymns.length === 0;
  prefetchShortListUrl(activeList);
  elements.playListButton.disabled = activeList.hymns.length === 0;

  const fragment = document.createDocumentFragment();

  activeList.hymns.forEach((number, index) => {
    const hymn = hymns.find((item) => item.number === number);
    if (!hymn) return;

    const shift = listShift(activeList, number);
    const selectedKey = hymnKeyLabel(hymn, shift);
    const note = activeList.notes?.[number] || "";
    const row = document.createElement("article");
    row.className = "setlist-row";
    row.innerHTML = `
      ${dragHandleHtml(index + 1)}
      <button type="button" class="setlist-open" data-action="open">
        <strong>${escapeHtml(hymn.title)}</strong>
        <small>${escapeHtml([hymn.artist, hymn.custom ? "En este teléfono" : `Alabanza ${hymn.number}`].filter(Boolean).join(" · "))}</small>
        ${note ? `<span class="setlist-note">${escapeHtml(note)}</span>` : ""}
      </button>
      <button type="button" class="key-pill${shift !== 0 ? " changed" : ""}" data-action="key" aria-label="Tono ${escapeHtml(selectedKey)}. Cambiar tono">${escapeHtml(selectedKey)}</button>
      <button type="button" class="kebab" data-action="menu" aria-label="Opciones de ${escapeHtml(hymn.title)}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/></svg>
      </button>
    `;

    row.querySelector('[data-action="open"]').addEventListener("click", () => {
      openViewer(number, { source: "setlist", listId: activeList.id });
    });
    row.querySelector('[data-action="key"]').addEventListener("click", () => openKeySheet(number));
    row.querySelector('[data-action="menu"]').addEventListener("click", () => openRowMenu(number));
    fragment.appendChild(row);
  });

  elements.setlistItems.appendChild(fragment);
  enableDragSort(elements.setlistItems, (from, to) => {
    const list = getActiveList();
    if (!list) return;
    list.hymns = moveInArray(list.hymns, from, to);
    list.updatedAt = Date.now();
    persistLists();
    renderListManager();
  });
}

function renderActiveListNote(list) {
  const note = (list.note || "").trim();
  elements.activeListNote.textContent = note;
  elements.activeListNote.classList.toggle("hidden", !note);
}

function createNewList() {
  if (savedLists.length >= MAX_LISTS) {
    showToast(`Solo puedes guardar ${MAX_LISTS} listados.`);
    return;
  }

  const newList = createListObject("", []);
  newList.date = todayIso();
  newList.time = "";
  newList.autoName = true;
  newList.name = autoListName(newList);
  savedLists.push(newList);
  persistLists();
  switchView("setlist");
  openListDetail(newList.id, { expandDetails: true });

  elements.setlistDate.focus();
  showToast("Nuevo listado creado. Elige la fecha y la hora.");
}

function deleteActiveList() {
  const activeList = getActiveList();
  if (!activeList) return;

  if (!confirm(`¿Deseas eliminar el listado “${displayListName(activeList)}”?`)) return;

  const currentIndex = savedLists.findIndex((list) => list.id === activeList.id);
  savedLists = savedLists.filter((list) => list.id !== activeList.id);

  if (savedLists.length > 0) {
    const nextIndex = Math.min(currentIndex, savedLists.length - 1);
    activeListId = savedLists[nextIndex].id;
  } else {
    activeListId = null;
  }

  listDetailOpen = false;
  persistLists();
  renderListManager();
  updateViewerAddButton();
  showToast("Listado eliminado.");
}

function selectList(listId) {
  openListDetail(listId);
}

function getActiveList() {
  return savedLists.find((list) => list.id === activeListId) || null;
}

function addToActiveList(number) {
  const activeList = getActiveList();
  if (!activeList) {
    showToast("Primero crea un listado.");
    return;
  }

  if (activeList.hymns.includes(number)) {
    showToast(`Esta alabanza ya está en “${displayListName(activeList)}”.`);
    return;
  }

  activeList.hymns.push(number);
  activeList.updatedAt = Date.now();
  persistLists();
  const searchHadFocus = document.activeElement === elements.listSearchInput;
  renderListManager();
  if (searchHadFocus) elements.listSearchInput.focus({ preventScroll: true });
  updateViewerAddButton();
  showToast(`Agregada a “${displayListName(activeList)}”.`);
}

function removeFromActiveList(number) {
  const activeList = getActiveList();
  if (!activeList) return;

  activeList.hymns = activeList.hymns.filter((item) => item !== number);
  if (activeList.keys) delete activeList.keys[number];
  if (activeList.notes) delete activeList.notes[number];
  activeList.updatedAt = Date.now();
  persistLists();
  renderListManager();
  updateViewerAddButton();
}

function moveActiveListItem(index, direction) {
  const activeList = getActiveList();
  if (!activeList) return;

  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= activeList.hymns.length) return;

  [activeList.hymns[index], activeList.hymns[targetIndex]] =
    [activeList.hymns[targetIndex], activeList.hymns[index]];

  activeList.updatedAt = Date.now();
  persistLists();
  renderListManager();
}

function openViewer(number, context = { source: "catalog", listId: null }) {
  scheduleNavSync();
  const hymn = hymns.find((item) => item.number === number);
  if (!hymn) return;
  rememberOpened(number);

  let resolvedContext = { source: "catalog", listId: null };

  if (context.source === "setlist") {
    const sourceList = savedLists.find(
      (list) => list.id === context.listId && list.hymns.includes(number)
    );
    if (sourceList) resolvedContext = { source: "setlist", listId: sourceList.id };
  }

  if (context.source === "shared" && sharedList?.hymns.includes(number)) {
    resolvedContext = { source: "shared", listId: sharedList.id };
  }

  if (context.source === "live" && liveSession?.state) {
    resolvedContext = { source: "live", listId: "live" };
  }

  if (context.source === "group") {
    const groupList = groupListById(context.group, context.listId);
    if (groupList?.items.some((item) => item.n === number)) {
      resolvedContext = { source: "group", listId: groupList.id, group: context.group };
    }
  }

  viewerContext = resolvedContext;
  if (currentHymn?.number !== hymn.number) hideSignal();
  currentHymn = hymn;

  const contextList = getViewerList();
  elements.viewerTitle.textContent = hymn.title;
  const artistLabel = hymn.artist ? hymn.artist : "Himnario IBSI";
  const numberLabel = hymn.custom ? "Agregada en este dispositivo" : `Alabanza ${hymn.number}`;
  elements.viewerSubtitle.textContent = contextList
    ? `${displayListName(contextList)} · ${artistLabel} · ${numberLabel}`
    : `${artistLabel} · ${numberLabel}`;
  updateAdminUi();

  elements.viewer.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  document.body.classList.add("viewer-open");
  updateTransposeDisplay();
  renderTransposedSheet();
  updateViewerAddButton();
  updateSetlistNavigation();
  updateViewerNote();
  elements.pageViewport.scrollTo({ top: 0, left: 0 });
  showPinchHintOnce();
  liveBroadcast();
  requestScreenAwake();
}

function closeViewer() {
  scheduleNavSync();
  const shouldReopenShared = viewerContext.source === "shared" && reopenSharedModalAfterViewer;

  elements.viewer.classList.add("hidden");
  releaseScreenAwake();
  elements.transposedSheet.replaceChildren();
  document.body.style.overflow = "";
  document.body.classList.remove("viewer-open");
  hideSignal();
  currentHymn = null;
  viewerContext = { source: "catalog", listId: null };
  swipeStart = null;

  if (shouldReopenShared && sharedList) {
    reopenSharedModalAfterViewer = false;
    openSharedListModal();
  }
}

function getViewerList() {
  if (viewerContext.source === "setlist") {
    return savedLists.find((list) => list.id === viewerContext.listId) || null;
  }

  if (viewerContext.source === "shared") {
    return sharedList;
  }

  if (viewerContext.source === "live") {
    return liveViewerList();
  }

  if (viewerContext.source === "group") {
    return groupViewerList(viewerContext.group, viewerContext.listId);
  }

  return null;
}

function isViewerListContext() {
  return Boolean(getViewerList());
}

function updateSetlistNavigation() {
  const list = getViewerList();

  if (!currentHymn || !list) {
    elements.setlistNavigation.classList.add("hidden");
    return;
  }

  const index = list.hymns.indexOf(currentHymn.number);
  if (index < 0) {
    elements.setlistNavigation.classList.add("hidden");
    return;
  }

  elements.setlistNavigation.classList.remove("hidden");
  elements.setlistPosition.textContent = `${index + 1} de ${list.hymns.length}`;

  const previous = index > 0
    ? hymns.find((item) => item.number === list.hymns[index - 1])
    : null;
  const next = index < list.hymns.length - 1
    ? hymns.find((item) => item.number === list.hymns[index + 1])
    : null;

  elements.previousHymnButton.disabled = !previous;
  elements.nextHymnButton.disabled = !next;
  elements.previousHymnName.textContent = previous
    ? `${previous.number}. ${previous.title}`
    : "Inicio del listado";
  elements.nextHymnName.textContent = next
    ? `${next.number}. ${next.title}`
    : "Fin del listado";
}

function navigateSetlist(direction) {
  if (!currentHymn) return;

  const list = getViewerList();
  if (!list) return;

  const currentIndex = list.hymns.indexOf(currentHymn.number);
  const targetIndex = currentIndex + direction;

  if (targetIndex < 0 || targetIndex >= list.hymns.length) return;

  if (viewerContext.source === "live" && liveSession) liveSession.localKeys = {};
  openViewer(list.hymns[targetIndex], {
    source: viewerContext.source,
    listId: list.id,
    group: viewerContext.group
  });
}

function changeTranspose(delta) {
  if (!currentHymn) return;
  const current = currentShift();
  setTranspose(Math.min(11, Math.max(-11, current + delta)));
}

function setTranspose(value) {
  if (!currentHymn) return;

  const number = currentHymn.number;
  const list = getViewerList();
  if (viewerContext.source === "live" && liveSession) {
    // Solo en este teléfono, hasta que el director cambie de alabanza o de tono.
    liveSession.localKeys = { ...(liveSession.localKeys || {}), [number]: value };
  } else if (list && viewerContext.source === "setlist") {
    list.keys = { ...(list.keys || {}), [number]: value };
    list.updatedAt = Date.now();
    persistLists();
  } else if (list && viewerContext.source === "shared") {
    list.keys = { ...(list.keys || {}), [number]: value };
  } else if (list && viewerContext.source === "group") {
    // En un grupo el tono es el mismo para todos.
    setGroupKey(viewerContext.group, viewerContext.listId, number, value);
    return;
  } else {
    transposeMap[String(number)] = value;
    saveTransposeMap();
  }
  updateTransposeDisplay();
  renderTransposedSheet();
  renderActiveList();
  liveBroadcast();
}

function getTranspose(number) {
  const value = Number(transposeMap[String(number)] || 0);
  return Number.isFinite(value) ? value : 0;
}

function updateTransposeDisplay() {
  if (!currentHymn) return;

  const shift = currentShift();
  elements.currentKey.textContent = transposeKey(
    currentHymn.originalKey,
    shift,
    currentHymn.preferFlats
  );
  elements.transposeAmount.textContent = formatTransposeAmount(shift);
  elements.transposeDown.disabled = shift <= -11;
  elements.transposeUp.disabled = shift >= 11;
  elements.transposeReset.disabled = shift === 0;
}

function formatTransposeAmount(shift) {
  if (shift === 0) return "Original";
  const sign = shift > 0 ? "+" : "";
  return `${sign}${shift}`;
}

function transposeKey(key, shift, preferFlats) {
  const match = /^([A-G])([#b]?)(.*)$/.exec(key);
  if (!match) return key;

  const [, root, accidental, suffix] = match;
  return `${transposeNote(root, accidental, shift, preferFlats)}${suffix}`;
}

function renderTransposedSheet() {
  if (!currentHymn) return;
  closeTipSheet();

  // Si una original fue corregida, la página del PDF ya no coincide: solo se muestra el texto.
  const hasPdf = !currentHymn.custom && !currentHymn.shared && !currentHymn.fixed;
  const usePdf = viewMode === "pdf" && hasPdf && !isSinger();
  elements.viewModeButton.classList.toggle("hidden", !hasPdf || isSinger());
  elements.viewModeButton.textContent = usePdf ? "Texto" : "PDF";
  elements.viewModeButton.setAttribute("aria-pressed", String(usePdf));
  elements.tipsButton.classList.toggle("hidden", usePdf || !tipsAvailable());
  elements.tipsButton.setAttribute("aria-pressed", String(tipsActive()));
  elements.viewModeButton.title = usePdf
    ? "Volver a la vista de texto con acordes arriba"
    : "Ver la página original del PDF";
  updateFontButtons();
  applySheetScale(fontScale);
  elements.transposedSheet.classList.toggle("chord-sheet", !usePdf);
  elements.transposedSheet.classList.toggle("pdf-sheet", usePdf);

  if (usePdf) {
    renderPdfSheet();
  } else {
    renderTextSheet();
  }
}

function renderTextSheet() {
  const rawSource = getHymnText(currentHymn);
  const source = rawSource && isSinger() ? lyricsOnly(rawSource) : rawSource;
  if (!source) {
    elements.transposedSheet.textContent = "No se encontró la letra de esta alabanza.";
    return;
  }

  const shift = currentShift();
  const parsed = ChordPro.parse(source);
  const header = document.createElement("header");
  header.className = "cs-header";
  header.innerHTML = `
    <h2>${currentHymn.custom ? "" : `<span>${currentHymn.number}.</span> `}${escapeHtml(currentHymn.title)}</h2>
    ${currentHymn.artist ? `<p>${escapeHtml(currentHymn.artist)}</p>` : ""}
  `;

  const body = ChordPro.render(parsed, {
    transposeChord: (chord) => transposeChordToken(chord, shift, currentHymn.preferFlats)
  });

  elements.transposedSheet.setAttribute(
    "aria-label",
    `Letra y acordes de ${currentHymn.title} en tono ${transposeKey(
      currentHymn.originalKey,
      shift,
      currentHymn.preferFlats
    )}`
  );
  elements.transposedSheet.replaceChildren(header, body);
  ChordPro.fitChords(body);
  if (tipsActive() && !isSinger() && window.ChordTips) {
    const key = transposeKey(currentHymn.originalKey, shift, currentHymn.preferFlats);
    ChordTips.decorate(body, key, currentHymn.preferFlats, openTipSheet);
  }
}

function layoutSheet(body) {
  ChordPro.fitChords(body);
  if (window.ChordTips) ChordTips.layout(body);
}

// ---------- Modo Consejos ----------

function tipsAvailable() {
  return Boolean(currentHymn && TIPS_TEST_NUMBERS.includes(currentHymn.number));
}

function tipsActive() {
  return tipsAvailable() && readSetting(STORAGE_KEYS.tips, "0") === "1";
}

function toggleTips() {
  writeSetting(STORAGE_KEYS.tips, tipsActive() ? "0" : "1");
  closeTipSheet();
  renderTransposedSheet();
  if (tipsActive()) showToast("Toca una etiqueta para ver el consejo completo.");
}

function openTipSheet(tips, chordName) {
  scheduleNavSync();
  closeTipSheet();
  const sheet = document.createElement("section");
  sheet.className = "tip-sheet";
  sheet.id = "tipSheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-label", `Consejos para ${chordName}`);
  const kinds = { antes: "tócalo antes", "en lugar": "en lugar del acorde", encima: "encima del acorde", final: "para terminar" };
  sheet.innerHTML = `
    <div class="tip-sheet-head">
      <h3>Ideas para ${escapeHtml(chordName)}</h3>
      <button class="modal-close" type="button" aria-label="Cerrar">×</button>
    </div>
    ${tips.map((tip) => `
      <div class="tip-option">
        <strong>${escapeHtml(tip.title)}<span class="tip-kind">${escapeHtml(kinds[tip.kind] || "")}</span></strong>
        <span class="tip-how">${escapeHtml(tip.how)}</span>
        <p>${escapeHtml(tip.why)}</p>
      </div>`).join("")}
  `;
  sheet.querySelector(".modal-close").addEventListener("click", closeTipSheet);
  elements.viewer.appendChild(sheet);
}

function closeTipSheet() {
  scheduleNavSync();
  document.querySelector("#tipSheet")?.remove();
}

function getHymnText(hymn) {
  if (hymn.custom || hymn.shared || hymn.fixed) return hymn.cho || "";
  return hymnTexts[String(hymn.number)] || "";
}

function changeFontScale(delta) {
  fontScale = Math.round(Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, fontScale + delta)) * 10) / 10;
  writeSetting(STORAGE_KEYS.fontScale, String(fontScale));
  renderTransposedSheet();
}

// ---------- Zoom con dos dedos ----------

let pinchState = null;

function touchDistance(touches) {
  const [a, b] = [touches[0], touches[1]];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
}

function startPinch(event) {
  if (!currentHymn || event.touches.length < 2) return;
  const viewport = elements.pageViewport;
  const rect = viewport.getBoundingClientRect();
  const centerX = (event.touches[0].clientX + event.touches[1].clientX) / 2 - rect.left;
  const centerY = (event.touches[0].clientY + event.touches[1].clientY) / 2 - rect.top;
  pinchState = {
    startDistance: touchDistance(event.touches),
    startScale: fontScale,
    scale: fontScale,
    centerX,
    centerY,
    // Punto del contenido que está bajo los dedos, en proporción, para mantenerlo ahí.
    ratioX: (viewport.scrollLeft + centerX) / Math.max(1, viewport.scrollWidth),
    ratioY: (viewport.scrollTop + centerY) / Math.max(1, viewport.scrollHeight),
    frame: null
  };
}

function movePinch(event) {
  const state = pinchState;
  const ratio = touchDistance(event.touches) / state.startDistance;
  state.scale = Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, state.startScale * ratio));
  if (state.frame) return;
  state.frame = requestAnimationFrame(() => {
    state.frame = null;
    if (pinchState !== state) return;
    applySheetScale(state.scale);
    const viewport = elements.pageViewport;
    viewport.scrollTop = state.ratioY * viewport.scrollHeight - state.centerY;
    viewport.scrollLeft = state.ratioX * viewport.scrollWidth - state.centerX;
  });
}

function endPinch() {
  const state = pinchState;
  pinchState = null;
  if (!state) return;
  if (state.frame) cancelAnimationFrame(state.frame);
  fontScale = Math.round(state.scale * 20) / 20;
  writeSetting(STORAGE_KEYS.fontScale, String(fontScale));
  applySheetScale(fontScale);
  updateFontButtons();
  const body = elements.transposedSheet.querySelector(".chord-sheet-body");
  if (body) layoutSheet(body);
}

function applySheetScale(scale) {
  elements.transposedSheet.style.setProperty("--sheet-scale", String(scale));
}

function updateFontButtons() {
  elements.fontSmaller.disabled = fontScale <= FONT_SCALE_MIN + 0.001;
  elements.fontLarger.disabled = fontScale >= FONT_SCALE_MAX - 0.001;
}

function showPinchHintOnce() {
  const isTouch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  if (!isTouch || readSetting(STORAGE_KEYS.pinchHint, "")) return;
  writeSetting(STORAGE_KEYS.pinchHint, "1");
  showToast("Pellizca con dos dedos para acercar o alejar.");
}

function loadHymnLayouts() {
  if (hymnLayouts) return Promise.resolve(hymnLayouts);
  if (!hymnLayoutsPromise) {
    hymnLayoutsPromise = fetch(`hymn_layouts.json?v=${APP_VERSION}`)
      .then((response) => {
        if (!response.ok) throw new Error("No se pudo leer el PDF.");
        return response.json();
      })
      .then((data) => {
        hymnLayouts = data;
        return data;
      })
      .catch((error) => {
        hymnLayoutsPromise = null;
        throw error;
      });
  }
  return hymnLayoutsPromise;
}

function renderPdfSheet() {
  if (!hymnLayouts) {
    const requested = currentHymn;
    elements.transposedSheet.textContent = "Cargando la página original…";
    loadHymnLayouts()
      .then(() => {
        if (currentHymn === requested && viewMode === "pdf") renderTransposedSheet();
      })
      .catch(() => {
        elements.transposedSheet.textContent =
          "No se pudo cargar la vista original. Revisa tu conexión e inténtalo de nuevo.";
      });
    return;
  }

  const layout = hymnLayouts[String(currentHymn.number)];
  if (!layout || !Array.isArray(layout.items)) {
    elements.transposedSheet.textContent = "No se encontró el formato de esta alabanza.";
    return;
  }

  const shift = currentShift();
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.classList.add("hymn-layout-svg");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    `Letra y acordes de ${currentHymn.title} en tono ${transposeKey(
      currentHymn.originalKey,
      shift,
      currentHymn.preferFlats
    )}`
  );
  svg.setAttribute("preserveAspectRatio", "xMidYMin meet");

  const group = document.createElementNS(svgNamespace, "g");
  group.setAttribute("class", "hymn-content");

  for (const item of layout.items) {
    const textElement = document.createElementNS(svgNamespace, "text");
    const isChordElement = item.isChord || item.isSeparator;
    const text = item.isChord
      ? transposeChordToken(item.text, shift, currentHymn.preferFlats)
      : item.text;

    textElement.setAttribute("x", String(item.x));
    textElement.setAttribute("y", String(item.y));
    textElement.setAttribute("font-size", String(item.fontSize));
    const fontFamily =
      item.fontFamily === "Arial"
        ? "Arial, Helvetica, sans-serif"
        : item.fontFamily === "Courier New"
          ? "'Courier New', Courier, monospace"
          : "'Times New Roman', Times, serif";
    textElement.setAttribute("font-family", fontFamily);
    textElement.setAttribute("font-weight", String(item.fontWeight));
    textElement.setAttribute("font-style", item.fontStyle || "normal");
    if (item.textAnchor) textElement.setAttribute("text-anchor", item.textAnchor);
    if (item.isChord) textElement.setAttribute("data-chord-token", "true");
    textElement.setAttribute("fill", item.color || (isChordElement ? "#075e6a" : "#111111"));
    textElement.setAttribute("text-rendering", "geometricPrecision");
    textElement.textContent = text;
    group.appendChild(textElement);
  }

  svg.appendChild(group);
  elements.transposedSheet.replaceChildren(svg);

  if (currentHymn.number >= 215) {
    resolveNewHymnChordCollisions(group);
  }

  requestAnimationFrame(() => {
    applyContentFitViewBox(svg, group, layout);
  });
}

function resolveNewHymnChordCollisions(group) {
  const chordElements = [...group.querySelectorAll('text[data-chord-token="true"]')];
  const rows = new Map();

  chordElements.forEach((element) => {
    const rowKey = roundValue(Number(element.getAttribute("y")));
    if (!rows.has(rowKey)) rows.set(rowKey, []);
    rows.get(rowKey).push(element);
  });

  rows.forEach((row) => {
    row.sort((first, second) =>
      Number(first.getAttribute("x")) - Number(second.getAttribute("x"))
    );

    for (let index = 0; index < row.length - 1; index += 1) {
      const current = row[index];
      const next = row[index + 1];
      const currentX = Number(current.getAttribute("x"));
      const nextX = Number(next.getAttribute("x"));
      const availableWidth = Math.max(4, nextX - currentX - 6);
      const currentWidth = current.getBBox().width;

      if (currentWidth <= availableWidth) continue;

      const originalSize = Number(current.getAttribute("font-size"));
      const reducedSize = Math.max(
        7,
        Math.floor(originalSize * (availableWidth / currentWidth) * 100) / 100
      );

      current.setAttribute("font-size", String(reducedSize));

      if (current.getBBox().width > availableWidth) {
        current.setAttribute("textLength", String(roundValue(availableWidth)));
        current.setAttribute("lengthAdjust", "spacingAndGlyphs");
      }
    }
  });
}

function applyContentFitViewBox(svg, group, layout) {
  let box;

  try {
    box = group.getBBox();
  } catch {
    box = { x: 0, y: 0, width: layout.width, height: layout.height };
  }

  if (!box.width || !box.height) {
    svg.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
    return;
  }

  const isPhone = window.matchMedia("(max-width: 600px)").matches;
  const minimumWidthRatio = isPhone ? 0.68 : 0.76;
  const horizontalPadding = Math.max(9, box.width * 0.025);
  const verticalPadding = Math.max(12, box.height * 0.025);

  const contentWidth = box.width + horizontalPadding * 2;
  const viewWidth = Math.min(
    layout.width,
    Math.max(contentWidth, layout.width * minimumWidthRatio)
  );

  const centerX = box.x + box.width / 2;
  let viewX = centerX - viewWidth / 2;
  viewX = Math.max(0, Math.min(viewX, layout.width - viewWidth));

  const viewY = Math.max(0, box.y - verticalPadding);
  const maximumHeight = Math.max(1, layout.height - viewY);
  const viewHeight = Math.min(
    maximumHeight,
    box.height + verticalPadding * 2
  );

  svg.setAttribute(
    "viewBox",
    `${roundValue(viewX)} ${roundValue(viewY)} ${roundValue(viewWidth)} ${roundValue(viewHeight)}`
  );
}

function roundValue(value) {
  return Math.round(value * 100) / 100;
}

function transposeChordToken(token, shift, preferFlats) {
  if (shift === 0) return token;

  const plain = token
    .replace(/^[([{¡¿]+/, "")
    .replace(/[)\]},.;:!?]+$/, "");

  if (/^[A-G]{2,}$/.test(plain)) {
    return token.replace(/[A-G]/g, (root) => {
      return transposeNote(root, "", shift, preferFlats);
    });
  }

  return token.replace(
    /(^|[-–—/(])([A-G])([#b]?)/g,
    (match, separator, root, accidental) => {
      return `${separator}${transposeNote(root, accidental, shift, preferFlats)}`;
    }
  );
}

function transposeNote(root, accidental, shift, preferFlats) {
  const source = `${root}${accidental}`;
  const index = NOTE_INDEX[source];
  if (index === undefined) return source;

  const nextIndex = (index + shift + 120) % 12;
  const useFlats = accidental === "b" || (accidental !== "#" && preferFlats);
  return (useFlats ? FLAT_NOTES : SHARP_NOTES)[nextIndex];
}

// ---------- Alabanzas agregadas en este dispositivo e importador ----------

function readSetting(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

function writeSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento disponible: la preferencia dura solo esta sesión.
  }
}

function loadCustomHymns() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEYS.customHymns) || "[]");
    return Array.isArray(data) ? data.filter((h) => h && h.number && h.cho) : [];
  } catch {
    return [];
  }
}

function persistCustomHymns() {
  try {
    localStorage.setItem(STORAGE_KEYS.customHymns, JSON.stringify(customHymns));
    return true;
  } catch {
    showToast("No se pudo guardar en este dispositivo.");
    return false;
  }
}

function mergeCustomHymnsIntoCatalog() {
  const fixes = new Map(originalFixes.map((fix) => [fix.number, fix]));
  hymns = originalHymns.map((hymn) => {
    const fix = fixes.get(hymn.number);
    return fix
      ? { ...hymn, title: fix.title, artist: fix.artist, originalKey: fix.originalKey, preferFlats: fix.preferFlats, cho: fix.cho, fixed: true }
      : hymn;
  });
  sharedSongs.forEach((hymn) => hymns.push({ ...hymn, shared: true }));
  customHymns.forEach((hymn) => hymns.push({ ...hymn, custom: true }));
}

// ---------- Alabanzas publicadas para todos (Cloudflare) ----------

function loadSharedSongsCache() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEYS.sharedSongs) || "[]");
    return Array.isArray(data) ? data.filter((s) => s && s.number && s.cho) : [];
  } catch {
    return [];
  }
}

function loadOriginalFixesCache() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEYS.originalFixes) || "[]");
    return Array.isArray(data) ? data.filter((f) => f && f.number && f.cho) : [];
  } catch {
    return [];
  }
}

async function refreshSharedSongs({ timeoutMs = 8000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${SHARED_API}/songs`, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const songs = (Array.isArray(data.songs) ? data.songs : []).map((s) => ({
      id: String(s.id || ""),
      number: Number(s.number),
      title: String(s.title || ""),
      artist: String(s.artist || ""),
      originalKey: String(s.originalKey || "C"),
      preferFlats: Boolean(s.preferFlats),
      cho: String(s.cho || "")
    }));
    const fixes = (Array.isArray(data.fixes) ? data.fixes : []).map((f) => ({
      number: Number(f.number),
      title: String(f.title || ""),
      artist: String(f.artist || ""),
      originalKey: String(f.originalKey || "C"),
      preferFlats: Boolean(f.preferFlats),
      cho: String(f.cho || "")
    }));
    const serverCategories = Array.isArray(data.categories)
      ? data.categories.map(sanitizeCategory).filter((category) => category.id)
      : null;
    const categoriesChanged = Boolean(serverCategories) && JSON.stringify(serverCategories) !== JSON.stringify(categories);
    if (categoriesChanged) {
      categories = serverCategories;
      writeSetting(STORAGE_KEYS.categories, JSON.stringify(serverCategories));
      invalidateCategoryCache();
      renderCategoryChip();
    }
    const songsChanged = JSON.stringify(songs) !== JSON.stringify(sharedSongs);
    const fixesChanged = JSON.stringify(fixes) !== JSON.stringify(originalFixes);
    if (songsChanged) applyNumberChanges(sharedSongs, songs);
    sharedSongs = songs;
    originalFixes = fixes;
    sharedSongsFromServer = true;
    writeSetting(STORAGE_KEYS.sharedSongs, JSON.stringify(songs));
    writeSetting(STORAGE_KEYS.originalFixes, JSON.stringify(fixes));
    if (songsChanged || fixesChanged) invalidateCategoryCache();
    return songsChanged || fixesChanged || categoriesChanged;
  } catch (error) {
    console.warn("No se pudieron actualizar las alabanzas publicadas:", error);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// Cuando se elimina una alabanza, las siguientes cambian de número. Los listados y los
// tonos guardados en este dispositivo se ajustan para que sigan apuntando a la misma canción.
function applyNumberChanges(oldSongs, newSongs) {
  if (!oldSongs.length || !oldSongs.every((s) => s.id)) return;
  const newById = new Map(newSongs.map((s) => [s.id, s.number]));
  const moved = new Map();
  const removed = new Set();
  oldSongs.forEach((s) => {
    if (!newById.has(s.id)) removed.add(s.number);
    else if (newById.get(s.id) !== s.number) moved.set(s.number, newById.get(s.id));
  });
  if (!moved.size && !removed.size) return;

  const remap = (n) => (moved.has(n) ? moved.get(n) : removed.has(n) ? null : n);
  savedLists.forEach((list) => {
    const next = list.hymns.map(remap).filter((n) => n !== null);
    if (next.join() !== list.hymns.join()) {
      const remapObject = (object) => {
        const result = {};
        Object.entries(object || {}).forEach(([key, value]) => {
          const target = remap(Number(key));
          if (target !== null) result[target] = value;
        });
        return result;
      };
      list.hymns = [...new Set(next)];
      list.keys = remapObject(list.keys);
      list.notes = remapObject(list.notes);
      list.updatedAt = Date.now();
    }
  });
  persistLists();

  const nextTranspose = {};
  Object.entries(transposeMap).forEach(([key, value]) => {
    const n = Number(key);
    if (!moved.has(n) && !removed.has(n)) nextTranspose[key] = value;
  });
  moved.forEach((to, from) => {
    if (transposeMap[String(from)] !== undefined) nextTranspose[String(to)] = transposeMap[String(from)];
  });
  transposeMap = nextTranspose;
  saveTransposeMap();
}

async function refreshSharedSongsAndRender() {
  const changed = await refreshSharedSongs();
  if (!changed) return;
  mergeCustomHymnsIntoCatalog();
  refreshCatalog();
  renderListManager();
  if (currentHymn?.shared) {
    const updated = hymns.find((h) => h.shared && h.id === currentHymn.id);
    if (updated) {
      openViewer(updated.number, viewerContext);
    } else {
      closeViewer();
    }
  } else if (currentHymn && !currentHymn.custom && !elements.viewer.classList.contains("hidden")) {
    const updated = hymns.find((h) => h.number === currentHymn.number && !h.custom && !h.shared);
    if (updated && updated.cho !== currentHymn.cho) openViewer(updated.number, viewerContext);
  }
}

function getAdminPin() {
  return readSetting(STORAGE_KEYS.adminPin, "");
}

async function ensureAdminPin() {
  const saved = getAdminPin();
  if (saved) return saved;
  const pin = prompt("Escribe la clave de administrador para publicar para todos:");
  if (!pin) return "";
  try {
    const response = await fetch(`${SHARED_API}/auth`, { headers: { Authorization: `Bearer ${pin.trim()}` } });
    if (response.status === 401) {
      showToast("Clave incorrecta.");
      return "";
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch {
    showToast("Sin conexión. Para publicar necesitas internet.");
    return "";
  }
  writeSetting(STORAGE_KEYS.adminPin, pin.trim());
  updateAdminUi();
  return pin.trim();
}

function forgetAdminPin() {
  try {
    localStorage.removeItem(STORAGE_KEYS.adminPin);
  } catch {
    // nada que borrar
  }
  updateAdminUi();
}

function updateAdminUi() {
  const admin = Boolean(getAdminPin());
  if (hymns.length && admin !== updateAdminUi.lastAdmin) {
    updateAdminUi.lastAdmin = admin;
    refreshCatalog();
  }
  elements.adminButton.textContent = admin ? "Salir de administrador" : "Soy administrador";
  elements.suggestionsButton.classList.toggle("hidden", !admin);
  if (currentHymn) {
    elements.editHymnButton.classList.toggle("hidden", !(currentHymn.custom || admin));
  }
}

async function callSharedApi(method, path, body) {
  const pin = await ensureAdminPin();
  if (!pin) return null;
  let response;
  try {
    response = await fetch(`${SHARED_API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${pin}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    showToast("Sin conexión. Para publicar necesitas internet.");
    return null;
  }
  if (response.status === 401) {
    forgetAdminPin();
    showToast("La clave de administrador ya no es válida. Vuelve a escribirla.");
    return null;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    showToast(data.error || "No se pudo completar. Inténtalo de nuevo.");
    return null;
  }
  return data;
}

function nextCustomNumber() {
  return customHymns.reduce((max, hymn) => Math.max(max, hymn.number + 1), CUSTOM_HYMN_START);
}

function importerSends() {
  const kind = importerState?.editingKind;
  return !getAdminPin() && kind !== "shared" && kind !== "original";
}

function openImporter(editNumber = null, suggestion = null) {
  scheduleNavSync();
  const editing = editNumber ? hymns.find((h) => h.number === editNumber) : null;
  const kind = editing ? (editing.shared ? "shared" : editing.custom ? "custom" : "original") : null;
  importerState = {
    editingNumber: editing ? editNumber : null,
    editingId: editing?.shared ? editing.id : null,
    editingKind: kind,
    suggestionId: suggestion?.id || null,
    previewShift: 0
  };
  const forEveryone = kind === "shared" || kind === "original";
  const eyebrow = elements.importerTitle.previousElementSibling;
  if (eyebrow) eyebrow.textContent = editing ? "Editar alabanza" : "Nueva alabanza";

  elements.importerTitle.textContent = editing
    ? (forEveryone ? `Corregir alabanza ${editing.number} (para todos)` : "Editar alabanza")
    : "Agregar alabanza";
  elements.saveLocalButton.classList.toggle("hidden", forEveryone);
  elements.publishButton.textContent = forEveryone
    ? "Guardar cambios para todos"
    : importerSends() ? "Enviar al desarrollador" : "Publicar para todos";
  const source = editing || suggestion;
  elements.importTitle.value = source?.title || "";
  elements.importArtist.value = source?.artist || "";
  elements.importKey.value = source?.originalKey || "";
  // Al editar, las divisiones (Estrofa, Coro, Final…) se escriben en el texto para poder cambiarlas.
  elements.importText.value = editing
    ? ChordPro.withSectionLabels(stripHeader(getHymnText(editing)))
    : suggestion ? ChordPro.withSectionLabels(stripHeader(suggestion.cho)) : "";
  elements.deleteCustomHymnButton.textContent = kind === "original" ? "Volver a la original" : "Eliminar";
  elements.deleteCustomHymnButton.classList.toggle("hidden", !editing || (kind === "original" && !editing.fixed));
  clearImportError();
  renderImportPreview();

  elements.importerModal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  (editing ? elements.importText : elements.importTitle).focus();
}

// Marca la parte donde está el cursor: Estrofa, Coro, Puente…
// - Si el cursor está en una etiqueta (o en la primera línea justo debajo de una), la cambia.
// - Si no, pone la etiqueta en la línea del cursor; si es a mitad de un bloque, lo parte en dos.
// - "Quitar etiqueta" deja la parte separada pero sin nombre (escribe "Sin etiqueta").
// - "Unir con la de arriba" borra el nombre de esa parte y la une con la de arriba.
const SECTION_LABEL_LINE = /^\s*(?:coro|puente|pre-?coro|precoro|intro|introducci[oó]n|final|estribillo|verso|estrofa|interludio|outro|instrumental|solo|tag|coda|nota|sin\s+etiqueta|sin\s+nombre)(?:\s*\d+)?\s*:?\s*(?:\(?x\s*\d+\)?)?\s*$/i;

function markSection(label) {
  const textarea = elements.importText;
  const lines = textarea.value.replace(/\r/g, "").split("\n");
  const caret = textarea.selectionStart ?? 0;
  let row = textarea.value.slice(0, caret).split("\n").length - 1;

  // En una línea vacía: se usa la siguiente línea con texto.
  while (row < lines.length - 1 && !lines[row].trim()) row += 1;
  // En la letra de una línea con acordes arriba: la parte empieza en la línea de los acordes.
  if (row > 0 && !ChordPro.isChordLine(lines[row] || "") && ChordPro.isChordLine(lines[row - 1])) row -= 1;

  let labelRow = -1;
  if (SECTION_LABEL_LINE.test(lines[row] || "")) labelRow = row;
  else if (row > 0 && SECTION_LABEL_LINE.test(lines[row - 1])) labelRow = row - 1;
  else if (row > 1 && !lines[row - 1].trim() && SECTION_LABEL_LINE.test(lines[row - 2])) labelRow = row - 2;

  let focusRow;
  if (label === "") {
    // Quitar la división: se borra el nombre de esta parte y se une con la parte de arriba.
    let top;
    if (SECTION_LABEL_LINE.test(lines[row] || "")) {
      top = row;
      lines.splice(row, 1);
    } else {
      let start = row;
      while (start > 0 && lines[start - 1].trim() && !SECTION_LABEL_LINE.test(lines[start - 1])) start -= 1;
      top = start;
      if (start > 0 && SECTION_LABEL_LINE.test(lines[start - 1])) {
        top = start - 1;
        lines.splice(top, 1);
      } else if (start > 1 && !lines[start - 1].trim() && SECTION_LABEL_LINE.test(lines[start - 2])) {
        top = start - 2;
        lines.splice(top, 1);
      }
    }
    // Quitar las líneas vacías que separaban esta parte de la de arriba (y la que quedó tras el nombre).
    while (top < lines.length && !lines[top].trim()) lines.splice(top, 1);
    while (top > 0 && !lines[top - 1].trim()) {
      lines.splice(top - 1, 1);
      top -= 1;
    }
    if (top === 0) showToast("Esta es la primera parte: solo se quitó su nombre.");
    focusRow = Math.min(top, lines.length - 1);
  } else if (labelRow >= 0) {
    lines[labelRow] = label;
    focusRow = labelRow;
  } else {
    const startsBlock = row === 0 || !lines[row - 1].trim();
    const insert = startsBlock ? [label] : ["", label];
    lines.splice(row, 0, ...insert);
    focusRow = row + insert.length - 1;
  }

  textarea.value = lines.join("\n");
  const position = lines.slice(0, focusRow).join("\n").length + (focusRow ? 1 : 0);
  textarea.focus();
  textarea.setSelectionRange(position, position + (lines[focusRow] || "").length);
  clearImportError();
  renderImportPreview();
}

function closeImporter() {
  scheduleNavSync();
  elements.importerModal.classList.add("hidden");
  if (elements.viewer.classList.contains("hidden")) document.body.style.overflow = "";
}

function stripHeader(cho) {
  return cho.replace(/^\s*\{(?:title|artist|key|flats)\s*:[^}]*\}\s*\n/gim, "").trim();
}

function importBodyAsChordPro() {
  const raw = elements.importText.value;
  if (!raw.trim()) return "";
  return ChordPro.looksLikeChordPro(raw) ? stripHeader(raw) : ChordPro.fromChordsOverLyrics(raw);
}

function importDetectedKey(body) {
  const typed = elements.importKey.value.trim();
  if (typed) return typed.charAt(0).toUpperCase() + typed.slice(1);
  return ChordPro.firstChord(body);
}

function autofillImportFields() {
  // Si la primera línea pegada parece "Título - Artista", se usa para rellenar los campos.
  const lines = elements.importText.value.replace(/\r/g, "").split("\n");
  const first = (lines[0] || "").trim();
  if (!first || ChordPro.isChordLine(first) || elements.importTitle.value.trim()) {
    renderImportPreview();
    return;
  }
  const match = /^(.+?)\s+[-–—]\s+(.+)$/.exec(first);
  if (match && first.length < 90 && /^\s*$/.test(lines[1] || "")) {
    elements.importTitle.value = match[1].trim();
    if (!elements.importArtist.value.trim()) elements.importArtist.value = match[2].trim();
    elements.importText.value = lines.slice(1).join("\n").replace(/^\s*\n/, "");
  }
  renderImportPreview();
}

function renderImportPreview() {
  const body = importBodyAsChordPro();
  const key = importDetectedKey(body);
  const preferFlats = /b/.test(key.slice(1, 2)) || ["F", "Dm"].includes(key);
  const shift = importerState.previewShift;
  elements.importPreviewKey.textContent = key ? transposeKey(key, shift, preferFlats) : "—";

  if (!body) {
    const hint = document.createElement("p");
    hint.className = "importer-hint";
    hint.textContent = "Aquí verás la alabanza con los acordes arriba de cada sílaba.";
    elements.importPreview.replaceChildren(hint);
    return;
  }

  const header = document.createElement("header");
  header.className = "cs-header";
  const title = elements.importTitle.value.trim();
  const artist = elements.importArtist.value.trim();
  header.innerHTML = `${title ? `<h2>${escapeHtml(title)}</h2>` : ""}${artist ? `<p>${escapeHtml(artist)}</p>` : ""}`;

  const rendered = ChordPro.render(ChordPro.parse(body), {
    transposeChord: (chord) => transposeChordToken(chord, shift, preferFlats)
  });
  elements.importPreview.replaceChildren(header, rendered);
  ChordPro.fitChords(rendered);
}

function buildImportedHymn() {
  const title = elements.importTitle.value.trim();
  const body = importBodyAsChordPro();
  if (!title) return { error: "Escribe el título de la alabanza.", field: elements.importTitle };
  if (!body) return { error: "Pega la letra con los acordes.", field: elements.importText };
  if (!/\[[^\]]+\]/.test(body)) {
    return {
      error: "No se encontraron acordes. Revisa que los acordes estén en la línea de arriba de la letra.",
      field: elements.importText
    };
  }

  const artist = elements.importArtist.value.trim();
  const originalKey = importDetectedKey(body) || "C";
  const preferFlats = /^[A-G]b/.test(originalKey) || /\[[A-G]b/.test(body);
  const cho = ChordPro.stringify({ title, artist, key: originalKey, flats: preferFlats }, body);
  return { hymn: { title, artist, originalKey, preferFlats, cho } };
}

function showImportError(message, field) {
  elements.importError.textContent = message;
  elements.importError.classList.remove("hidden");
  field?.focus();
}

function clearImportError() {
  elements.importError.classList.add("hidden");
  elements.importError.textContent = "";
}

async function publishImportedHymn() {
  const result = buildImportedHymn();
  if (result.error) {
    showImportError(result.error, result.field);
    return;
  }

  const { title, artist, originalKey, preferFlats, cho } = result.hymn;
  const payload = { title, artist, key: originalKey, flats: preferFlats, cho };
  const editingShared = importerState.editingKind === "shared";

  if (importerState.editingKind === "original") {
    const number = importerState.editingNumber;
    elements.publishButton.disabled = true;
    const saved = await callSharedApi("PUT", `/fixes/${number}`, payload);
    elements.publishButton.disabled = false;
    if (!saved?.fix) return;
    await refreshSharedSongs();
    mergeCustomHymnsIntoCatalog();
    refreshCatalog();
    closeImporter();
    showToast("Corrección guardada. Les llegará a todos al abrir la app.");
    openViewer(number, viewerContext);
    return;
  }

  elements.publishButton.disabled = true;
  const data = editingShared
    ? await callSharedApi("PUT", `/songs/${importerState.editingId}`, payload)
    : await callSharedApi("POST", "/songs", payload);
  elements.publishButton.disabled = false;
  if (!data?.song) return;

  // Era una alabanza que alguien mandó: ya está publicada, se quita de "Alabanzas enviadas".
  if (importerState.suggestionId) await callSharedApi("DELETE", `/suggestions/${importerState.suggestionId}`);

  // Si era una alabanza guardada solo en este dispositivo, ya no hace falta la copia local.
  if (importerState.editingKind === "custom") {
    const oldNumber = importerState.editingNumber;
    customHymns = customHymns.filter((h) => h.number !== oldNumber);
    persistCustomHymns();
    savedLists.forEach((list) => {
      list.hymns = list.hymns.map((n) => (n === oldNumber ? data.song.number : n));
    });
    persistLists();
  }

  await refreshSharedSongs();
  mergeCustomHymnsIntoCatalog();
  refreshCatalog();
  renderListManager();
  closeImporter();
  showToast(editingShared
    ? "Cambios publicados. Les llegará a todos al abrir la app."
    : `Publicada como alabanza ${data.song.number}. Les llegará a todos al abrir la app.`);
  openViewer(data.song.number);
}

// "Enviar al desarrollador": se guarda para la persona (Mis alabanzas) y se manda al encargado,
// que la revisa y, si está bien, la publica para todos.
function sendImportedHymnToDeveloper() {
  const result = buildImportedHymn();
  if (result.error) {
    showImportError(result.error, result.field);
    return;
  }
  const number = saveImportedHymn({ quiet: true });
  if (!number) return;
  const { title, artist, originalKey, preferFlats, cho } = result.hymn;
  openSheet("Enviar al desarrollador", (body) => {
    const note = document.createElement("p");
    note.className = "sheet-note";
    note.textContent = "La revisa y, si está bien, la agrega al himnario para que la tengan todos. Ya quedó guardada para ti en este dispositivo.";
    const from = makeInput("text", { value: savedMyName(), maxLength: 40, placeholder: "Ej.: David" });
    const message = makeInput("text", { maxLength: 200, placeholder: "Ej.: La cantamos en Navidad" });
    let busy = false;
    body.append(note, sheetField("Tu nombre (opcional)", from), sheetField("Algo que quieras decirle (opcional)", message), sheetButtons(["Enviar", "primary", async (event) => {
      if (busy) return;
      busy = true;
      event.currentTarget.disabled = true;
      try {
        const response = await fetch(`${SHARED_API}/suggestions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, artist, key: originalKey, flats: preferFlats, cho, from: from.value.trim(), note: message.value.trim() })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "No se pudo enviar. Intenta más tarde.");
        closeSheet();
        showToast("¡Enviada! Gracias. Cuando se agregue, les aparecerá a todos.");
      } catch (error) {
        busy = false;
        event.currentTarget.disabled = false;
        showToast(error instanceof TypeError ? "Para enviarla necesitas internet. Ya está guardada para ti." : error.message);
      }
    }], ["Ahora no", "secondary-dark", closeSheet]));
  });
}

// Administrador: las alabanzas que mandó la gente. Se abren en el editor para revisarlas y publicarlas.
async function openSuggestions() {
  const data = await callSharedApi("GET", "/suggestions");
  if (!data) return;
  const list = Array.isArray(data.suggestions) ? data.suggestions : [];
  openSheet(`Alabanzas enviadas (${list.length})`, (body) => {
    if (!list.length) {
      const empty = document.createElement("p");
      empty.className = "sheet-note";
      empty.textContent = "No hay alabanzas esperando revisión.";
      body.append(empty);
      return;
    }
    list.forEach((item) => {
      const when = new Date(item.created).toLocaleDateString("es", { day: "numeric", month: "short" });
      const hint = [item.from ? `De ${item.from}` : "", when, item.note ? `“${item.note}”` : ""].filter(Boolean).join(" · ");
      body.append(sheetAction(item.title, () => {
        openSheet(item.title, (inner) => {
          inner.append(
            sheetAction("Revisar y publicar", () => {
              closeSheet();
              openImporter(null, item);
            }, { hint: "Se abre en el editor. Al publicarla se quita de esta lista." }),
            sheetAction("Descartar", async () => {
              if (!confirm(`¿Descartar “${item.title}”? Se quita de la lista.`)) return;
              const removed = await callSharedApi("DELETE", `/suggestions/${item.id}`);
              if (!removed) return;
              closeSheet();
              showToast("Descartada.");
            }, { danger: true })
          );
        });
      }, { hint }));
    });
  });
}

function saveImportedHymn({ quiet = false } = {}) {
  const result = buildImportedHymn();
  if (result.error) {
    showImportError(result.error, result.field);
    return null;
  }

  const editing = importerState.editingKind === "custom" ? importerState.editingNumber : null;
  const number = editing || nextCustomNumber();
  const hymn = { number, ...result.hymn };
  const index = customHymns.findIndex((h) => h.number === number);
  if (index >= 0) customHymns[index] = hymn;
  else customHymns.push(hymn);
  if (!persistCustomHymns()) return;

  mergeCustomHymnsIntoCatalog();
  renderCatalog(hymns);
  closeImporter();
  if (!quiet) showToast(editing ? "Alabanza actualizada." : "Alabanza guardada para ti en este dispositivo.");
  openViewer(number);
  return number;
}

async function deleteCustomHymn() {
  const number = importerState.editingNumber;
  if (importerState.editingKind === "original") {
    if (!confirm(`¿Quitar las correcciones de la alabanza ${number} y volver a como era originalmente? Cambia para todos.`)) return;
    const data = await callSharedApi("DELETE", `/fixes/${number}`);
    if (!data) return;
    await refreshSharedSongs();
    mergeCustomHymnsIntoCatalog();
    refreshCatalog();
    closeImporter();
    showToast("Alabanza devuelta a la original.");
    openViewer(number, viewerContext);
    return;
  }
  const hymn = hymns.find((h) => h.number === number && (h.custom || h.shared));
  if (!hymn) return;

  if (hymn.shared) {
    const removed = await deleteSharedHymn(hymn);
    if (removed) closeImporter();
    return;
  }

  if (!confirm(`¿Eliminar “${hymn.title}” de este dispositivo?`)) return;

  customHymns = customHymns.filter((h) => h.number !== number);
  persistCustomHymns();
  mergeCustomHymnsIntoCatalog();
  cleanSavedListsAgainstCatalog();
  refreshCatalog();
  renderListManager();
  closeImporter();
  if (currentHymn?.number === number) closeViewer();
  showToast("Alabanza eliminada.");
}

async function deleteSharedHymn(hymn) {
  const following = hymns.filter((h) => h.shared && h.number > hymn.number).length;
  const shiftNote = following
    ? `\n\nLas ${following} alabanza${following === 1 ? "" : "s"} siguiente${following === 1 ? "" : "s"} bajan un número (la ${hymn.number + 1} pasa a ser la ${hymn.number}).`
    : "";
  if (!confirm(`¿Eliminar “${hymn.number}. ${hymn.title}” POR COMPLETO, para todos?\n\nNo se puede deshacer.${shiftNote}`)) return false;
  if (currentHymn?.id === hymn.id) closeViewer();
  const data = await callSharedApi("DELETE", `/songs/${hymn.id}`);
  if (!data) return false;
  await refreshSharedSongs();
  mergeCustomHymnsIntoCatalog();
  cleanSavedListsAgainstCatalog();
  refreshCatalog();
  renderListManager();
  showToast(following ? "Eliminada. Los números siguientes se recorrieron." : "Alabanza eliminada para todos.");
  return true;
}

// ---------- Eliminar / ocultar alabanzas (en prueba) ----------

function loadHiddenHymns() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEYS.hiddenHymns) || "[]");
    return new Set(Array.isArray(data) ? data.map(Number).filter(Number.isInteger) : []);
  } catch {
    return new Set();
  }
}

function persistHiddenHymns() {
  writeSetting(STORAGE_KEYS.hiddenHymns, JSON.stringify([...hiddenHymns]));
}

function isHidden() {
  // Ya no se ocultan alabanzas por dispositivo (las originales no se eliminan).
  return false;
}

function canDelete(hymn) {
  if (hymn.custom) return true;
  return Boolean(hymn.shared && getAdminPin());
}

function deleteHymnFromCatalog(hymn) {
  if (!canDelete(hymn)) return;
  if (hymn.shared) {
    deleteSharedHymn(hymn);
    return;
  }
  if (!confirm(`¿Eliminar “${hymn.title}” de este dispositivo?\n\nEsta alabanza la agregaste tú y no se puede recuperar.`)) return;
  customHymns = customHymns.filter((h) => h.number !== hymn.number);
  persistCustomHymns();
  mergeCustomHymnsIntoCatalog();
  cleanSavedListsAgainstCatalog();
  renderListManager();
  showToast("Alabanza eliminada.");
  refreshCatalog();
}

function restoreHiddenHymns() {
  const count = hiddenHymns.size;
  if (!count) return;
  hiddenHymns.clear();
  persistHiddenHymns();
  refreshCatalog();
  showToast(`${count} alabanza${count === 1 ? "" : "s"} recuperada${count === 1 ? "" : "s"}.`);
}

function refreshCatalog() {
  // Volver a aplicar la búsqueda que esté escrita.
  elements.searchInput.dispatchEvent(new Event("input"));
}

function renderCatalogTools() {
  const hiddenCount = 0;
  const customCount = customHymns.length;
  elements.restoreHiddenButton.classList.toggle("hidden", hiddenCount === 0);
  elements.restoreHiddenButton.textContent =
    `Mostrar eliminadas (${hiddenCount})`;
  elements.sendCustomHymnsButton.classList.toggle("hidden", customCount === 0);
  elements.customHymnsNote.textContent = customCount
    ? `Tienes ${customCount} alabanza${customCount === 1 ? "" : "s"} guardada${customCount === 1 ? "" : "s"} solo en este teléfono.`
    : "No tienes alabanzas guardadas solo en este teléfono.";
  const mineChip = elements.catalogFilters.querySelector('[data-filter="mias"]');
  mineChip.classList.toggle("hidden", customCount === 0);
  if (customCount === 0 && catalogFilter === "mias") catalogFilter = "all";
  elements.sendCustomHymnsButton.textContent =
    `Enviar mis alabanzas agregadas (${customCount}) a otro teléfono`;
  elements.catalogTools.classList.remove("hidden");
}

// ---------- Mudanza de GitHub Pages a Cloudflare ----------

function showMoveBannerIfOldAddress() {
  if (!OLD_HOSTS.includes(window.location.hostname)) return;
  elements.moveBanner.classList.remove("hidden");
  elements.moveButton.onclick = moveToNewAddress;
}

async function moveToNewAddress() {
  const data = {
    v: 1,
    lists: savedLists,
    active: activeListId,
    tr: transposeMap,
    custom: customHymns,
    hidden: [...hiddenHymns],
    view: viewMode,
    font: fontScale
  };
  let url = PUBLIC_URL;
  try {
    const packed = await compressText(JSON.stringify(data));
    url += packed ? `#migrar=z${packed}` : `#migrar=j${encodeSharePayload(data)}`;
  } catch {
    // Sin datos que pasar: se abre la dirección nueva igual.
  }
  window.location.href = url;
}

async function receiveMigration() {
  const encoded = window.location.hash.replace(/^#migrar=/, "");
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  let data;
  try {
    data = encoded.charAt(0) === "z"
      ? JSON.parse(await decompressText(encoded.slice(1)))
      : decodeSharePayload(encoded.slice(1));
  } catch (error) {
    console.error(error);
    showToast("No se pudieron pasar tus datos de la dirección anterior.");
    return;
  }
  if (!data || data.v !== 1) return;

  let added = 0;
  (Array.isArray(data.lists) ? data.lists : []).forEach((list) => {
    if (!list || !Array.isArray(list.hymns) || savedLists.length >= MAX_LISTS) return;
    const duplicate = savedLists.some(
      (l) => displayListName(l) === displayListName(list) && l.hymns.join() === list.hymns.join()
    );
    if (duplicate) return;
    savedLists.push({
      ...createListObject(String(list.name || "Listado").slice(0, 80), list.hymns.map(Number)),
      updatedAt: Number(list.updatedAt) || Date.now()
    });
    added += 1;
  });
  if (!activeListId && savedLists.length) activeListId = savedLists[0].id;
  persistLists();

  if (data.tr && typeof data.tr === "object") {
    transposeMap = { ...data.tr, ...transposeMap };
    saveTransposeMap();
  }
  (Array.isArray(data.custom) ? data.custom : []).forEach((h) => {
    if (!h || !h.cho || customHymns.some((c) => c.title === h.title && c.cho === h.cho)) return;
    customHymns.push({ ...h, number: nextCustomNumber() });
  });
  persistCustomHymns();
  (Array.isArray(data.hidden) ? data.hidden : []).forEach((n) => hiddenHymns.add(Number(n)));
  persistHiddenHymns();
  if (data.view === "pdf" || data.view === "texto") {
    viewMode = data.view;
    writeSetting(STORAGE_KEYS.viewMode, viewMode);
  }
  if (Number(data.font)) {
    fontScale = Number(data.font);
    writeSetting(STORAGE_KEYS.fontScale, String(fontScale));
  }

  mergeCustomHymnsIntoCatalog();
  renderListManager();
  showToast(added
    ? `Listo: se ${added === 1 ? "pasó 1 listado" : `pasaron ${added} listados`}. Instala la app desde aquí.`
    : "Listo: ya estás en la nueva dirección. Instala la app desde aquí.");
}

// ---------- Pasar alabanzas agregadas a otro teléfono ----------

async function compressText(text) {
  if (typeof CompressionStream === "undefined") return null;
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  const buffer = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  buffer.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function decompressText(encoded) {
  const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

async function sendCustomHymns() {
  if (!customHymns.length) return;
  const songs = customHymns.map((h) => ({
    t: h.title, a: h.artist || "", k: h.originalKey, f: h.preferFlats ? 1 : 0, c: h.cho
  }));
  const json = JSON.stringify({ v: 1, s: songs });
  const compressed = await compressText(json).catch(() => null);
  const payload = compressed ? `z${compressed}` : `j${encodeSharePayload({ v: 1, s: songs })}`;

  const base = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
    ? PUBLIC_URL
    : `${window.location.origin}${window.location.pathname}`;
  const url = `${base}#songs=${payload}`;
  const text = `🎶 Himnario IBSI: ${songs.length} alabanza${songs.length === 1 ? "" : "s"} para agregar.\nÁbrelo en el teléfono:`;

  try {
    if (navigator.share) {
      await navigator.share({ title: "Himnario IBSI — alabanzas", text, url });
      return;
    }
    await copyShareContent(`${text}\n${url}`);
    showToast("Enlace copiado. Envíatelo por WhatsApp y ábrelo en el teléfono.");
  } catch (error) {
    if (error?.name === "AbortError") return;
    try {
      await copyShareContent(`${text}\n${url}`);
      showToast("Enlace copiado. Envíatelo por WhatsApp y ábrelo en el teléfono.");
    } catch {
      showToast("No fue posible crear el enlace.");
    }
  }
}

async function receiveSharedSongs() {
  const encoded = window.location.hash.replace(/^#songs=/, "");
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);

  let songs;
  try {
    const kind = encoded.charAt(0);
    const data = kind === "z"
      ? JSON.parse(await decompressText(encoded.slice(1)))
      : decodeSharePayload(encoded.slice(1));
    songs = (data && data.v === 1 && Array.isArray(data.s) ? data.s : [])
      .filter((s) => s && typeof s.t === "string" && typeof s.c === "string" && s.c.length < 50000);
  } catch (error) {
    console.error(error);
    showToast("El enlace de alabanzas no es válido o está incompleto.");
    return;
  }
  if (!songs.length) {
    showToast("El enlace no trae alabanzas.");
    return;
  }

  const newSongs = songs.filter(
    (s) => !customHymns.some((h) => h.title === s.t && h.cho === s.c)
  );
  if (!newSongs.length) {
    showToast("Ya tienes estas alabanzas en este dispositivo.");
    return;
  }

  const names = newSongs.slice(0, 8).map((s) => `• ${s.t}`).join("\n");
  const more = newSongs.length > 8 ? `\n… y ${newSongs.length - 8} más` : "";
  if (!confirm(`¿Agregar ${newSongs.length} alabanza${newSongs.length === 1 ? "" : "s"} a este dispositivo?\n\n${names}${more}`)) return;

  let next = nextCustomNumber();
  newSongs.forEach((s) => {
    customHymns.push({
      number: next,
      title: s.t.slice(0, 100),
      artist: String(s.a || "").slice(0, 100),
      originalKey: String(s.k || ChordPro.firstChord(s.c) || "C").slice(0, 4),
      preferFlats: Boolean(s.f),
      cho: s.c
    });
    next += 1;
  });
  if (!persistCustomHymns()) return;
  mergeCustomHymnsIntoCatalog();
  refreshCatalog();
  showToast(`${newSongs.length} alabanza${newSongs.length === 1 ? "" : "s"} agregada${newSongs.length === 1 ? "" : "s"}.`);
}

function updateViewerAddButton() {
  if (!currentHymn) return;

  const activeList = getActiveList();

  if (!activeList) {
    elements.viewerAddButton.textContent = "Crear listado";
    elements.viewerAddButton.disabled = false;
    elements.viewerAddButton.title = "Crear un listado antes de agregar la alabanza";
    return;
  }

  const exists = activeList.hymns.includes(currentHymn.number);
  elements.viewerAddButton.textContent = exists ? "Agregada" : "Agregar";
  elements.viewerAddButton.disabled = exists;
  elements.viewerAddButton.title =
    `${exists ? "Ya está en" : "Agregar a"} ${displayListName(activeList)}`;
}

async function shareActiveList() {
  const list = getActiveList();
  if (!list || list.hymns.length === 0) {
    showToast("Agrega al menos una alabanza antes de compartir.");
    return;
  }

  const shareUrl = await buildShortListUrl(list);
  const shareText = buildWhatsAppShareText(list);

  try {
    if (navigator.share) {
      await navigator.share({
        title: `Himnario IBSI — ${displayListName(list)}`,
        text: shareText,
        url: shareUrl
      });
      return;
    }

    await copyShareContent(`${shareText}\n\n${shareUrl}`);
    showToast("Listado copiado. Pégalo en WhatsApp.");
  } catch (error) {
    if (error?.name === "AbortError") return;

    try {
      await copyShareContent(`${shareText}\n\n${shareUrl}`);
      showToast("Listado copiado. Pégalo en WhatsApp.");
    } catch {
      showToast("No fue posible compartir el listado.");
    }
  }
}

// Enlace corto: se guarda el listado en el servidor y el enlace lleva solo su código.
// Sin internet se usa el enlace largo de siempre.
// Se prepara al abrir el listado, para que al tocar Compartir el menú salga al instante
// (en iPhone, Safari solo deja abrirlo justo después del toque).
const shortListUrls = new Map();

function prefetchShortListUrl(list) {
  if (!list?.hymns?.length) return;
  const key = JSON.stringify(sharedListPayload(list));
  if (shortListUrls.has(key)) return;
  shortListUrls.set(key, buildShortListUrl(list, true));
}

async function buildShortListUrl(list, fresh = false) {
  const key = JSON.stringify(sharedListPayload(list));
  if (!fresh && shortListUrls.has(key)) {
    const cached = await shortListUrls.get(key);
    if (cached) return cached;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(`${SHARED_API}/lists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sharedListPayload(list)),
      signal: controller.signal
    });
    clearTimeout(timer);
    const data = await response.json();
    if (response.ok && data.code) return `${window.location.origin}${window.location.pathname}l/${data.code}`;
  } catch {
    // Se usa el enlace largo.
  }
  if (fresh) shortListUrls.delete(key);
  return fresh ? null : buildSharedListUrl(list);
}

function sharedListPayload(list) {
  return {
    v: 1,
    n: displayListName(list).slice(0, 80),
    h: list.hymns,
    ...(list.date ? { d: list.date } : {}),
    ...(list.time ? { t: list.time } : {}),
    ...(Object.keys(list.keys || {}).length ? { k: list.keys } : {}),
    ...(Object.keys(list.notes || {}).length ? { o: list.notes } : {}),
    ...(list.note ? { m: list.note.slice(0, 300) } : {})
  };
}

function buildSharedListUrl(list) {
  const encoded = encodeSharePayload(sharedListPayload(list));
  return `${window.location.origin}${window.location.pathname}#list=${encoded}`;
}

// Mensaje para WhatsApp: nombre, fecha, solo los nombres de las alabanzas en orden
// y el enlace corto que abre el listado completo (ahí se ven los tonos).
function buildWhatsAppShareText(list) {
  const items = list.hymns.map((number) => hymns.find((item) => item.number === number)).filter(Boolean);
  const when = formatListWhen(list);
  const lines = items.map((hymn, index) => `${index + 1}. ${hymn.title}`);
  // Título (y fecha si tiene), una línea libre y las alabanzas numeradas.
  return [`🎶 *${displayListName(list)}*`, ...(when ? [when] : []), "", ...lines].join("\n");
}

async function copyShareContent(content) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(content);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = content;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const successful = document.execCommand("copy");
  textarea.remove();

  if (!successful) throw new Error("No se pudo copiar.");
}

function encodeSharePayload(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeSharePayload(encoded) {
  const normalized = encoded
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const padding = "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(normalized + padding);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

// Enlace corto (#l=CODIGO): el listado está guardado en el servidor.
// Enlace largo (#list=…): el listado va dentro del enlace (los que ya se enviaron antes siguen sirviendo).
async function parseSharedListFromHash() {
  const short = window.location.hash.match(/^#l=([A-Za-z0-9]{8})$/);
  const match = short ? null : window.location.hash.match(/^#list=([A-Za-z0-9_-]+)$/);
  if (!short && !match) return null;

  try {
    let payload;
    if (short) {
      const response = await fetch(`${SHARED_API}/lists/${short[1]}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Listado no encontrado.");
      payload = (await response.json()).list;
    } else {
      payload = decodeSharePayload(match[1]);
    }
    if (!payload || payload.v !== 1 || !Array.isArray(payload.h)) {
      throw new Error("Formato de listado no válido.");
    }

    const allowedNumbers = new Set(hymns.map((hymn) => hymn.number));
    const hymnNumbers = [...new Set(
      payload.h
        .map(Number)
        .filter((number) => Number.isInteger(number) && allowedNumbers.has(number))
    )];

    if (hymnNumbers.length === 0) {
      throw new Error("El listado compartido no contiene alabanzas válidas.");
    }

    return {
      id: `shared-${Date.now()}`,
      name: String(payload.n || "Listado compartido").slice(0, 80),
      hymns: hymnNumbers,
      date: validIsoDate(payload.d),
      time: validTime(payload.t),
      keys: sanitizeListKeys(payload.k, hymnNumbers),
      notes: sanitizeListNotes(payload.o, hymnNumbers),
      note: typeof payload.m === "string" ? payload.m.slice(0, 300) : "",
      shared: true
    };
  } catch (error) {
    console.error(error);
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    showToast("El enlace del listado no es válido.");
    return null;
  }
}

function renderSharedListModal() {
  if (!sharedList) return;

  elements.sharedListTitle.textContent = displayListName(sharedList);
  elements.sharedListSummary.textContent =
    `${sharedList.hymns.length} alabanza${sharedList.hymns.length === 1 ? "" : "s"} en orden.`;
  elements.sharedListItems.innerHTML = "";
  elements.openSharedListButton.disabled = sharedList.hymns.length === 0;
  elements.saveSharedListButton.disabled = savedLists.length >= MAX_LISTS;
  elements.saveSharedListButton.textContent = savedLists.length >= MAX_LISTS
    ? `Límite de ${MAX_LISTS} listados`
    : "Guardar en mis listados";

  const fragment = document.createDocumentFragment();

  sharedList.hymns.forEach((number, index) => {
    const hymn = hymns.find((item) => item.number === number);
    if (!hymn) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "shared-list-item";
    button.innerHTML = `
      <span class="shared-position">${index + 1}</span>
      <span class="shared-list-copy">
        <strong>${hymn.number}. ${escapeHtml(hymn.title)}</strong>
        ${hymn.artist ? `<small>${escapeHtml(hymn.artist)}</small>` : ""}
        ${sharedList.notes?.[number] ? `<small class="setlist-note">${escapeHtml(sharedList.notes[number])}</small>` : ""}
      </span>
      <span class="key-pill small">${escapeHtml(hymnKeyLabel(hymn, listShift(sharedList, number)))}</span>
    `;
    button.addEventListener("click", () => {
      closeSharedListModal(false);
      reopenSharedModalAfterViewer = true;
      openViewer(hymn.number, { source: "shared", listId: sharedList.id });
    });
    fragment.appendChild(button);
  });

  elements.sharedListItems.appendChild(fragment);
}

function openSharedListModal() {
  scheduleNavSync();
  if (!sharedList) return;
  renderSharedListModal();
  elements.sharedListModal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeSharedListModal(clearLink) {
  scheduleNavSync();
  elements.sharedListModal.classList.add("hidden");
  document.body.style.overflow = "";

  if (clearLink) {
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    sharedList = null;
    reopenSharedModalAfterViewer = false;
  }
}

function importSharedList() {
  if (!sharedList) return;

  if (savedLists.length >= MAX_LISTS) {
    showToast(`Ya tienes ${MAX_LISTS} listados. Elimina uno para guardar este.`);
    return;
  }

  const imported = createListObject(
    uniqueImportedListName(displayListName(sharedList)),
    sharedList.hymns
  );
  imported.date = sharedList.date || "";
  imported.time = sharedList.time || "";
  imported.autoName = false;
  imported.keys = { ...(sharedList.keys || {}) };
  imported.notes = { ...(sharedList.notes || {}) };
  imported.note = sharedList.note || "";

  savedLists.push(imported);
  persistLists();

  closeSharedListModal(true);
  switchView("setlist");
  openListDetail(imported.id);
  showToast("Listado compartido guardado.");
}

function uniqueImportedListName(baseName) {
  const cleanBase = baseName.trim() || "Listado compartido";
  if (!savedLists.some((list) => normalize(displayListName(list)) === normalize(cleanBase))) {
    return cleanBase;
  }

  const sharedName = `${cleanBase} (compartido)`;
  if (!savedLists.some((list) => normalize(displayListName(list)) === normalize(sharedName))) {
    return sharedName;
  }

  let number = 2;
  while (
    savedLists.some(
      (list) => normalize(displayListName(list)) === normalize(`${sharedName} ${number}`)
    )
  ) {
    number += 1;
  }

  return `${sharedName} ${number}`;
}

// ---------- Inicio (v3.27) ----------
// Lo que se usa hoy, a la mano: saludo, buscador, quién está dirigiendo, el próximo listado,
// accesos rápidos y las alabanzas abiertas hace poco.

const RECENT_KEY = "ibsi-recent-v1";

function recentHymns() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

function rememberOpened(number) {
  const recent = recentHymns();
  if (recent[0] === number) return;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([number, ...recent.filter((n) => n !== number)].slice(0, 8)));
  } catch { /* sin espacio */ }
}

function homeGreeting(now) {
  const h = now.getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

function renderHome() {
  const now = new Date();
  elements.homeDate.textContent = `${WEEKDAYS[now.getDay()]} ${now.getDate()} de ${MONTHS_LONG[now.getMonth()]}`;
  const name = savedMyName().trim().split(" ")[0];
  elements.homeTitle.textContent = `${homeGreeting(now)}${name ? `, ${name}` : ""}`;

  // Alguien de mis grupos está dirigiendo (y no soy yo).
  const liveGroup = groupsState.find((g) => g.live && g.live.directorId !== g.me?.id);
  if (liveGroup) {
    const director = (liveGroup.members || []).find((m) => m.id === liveGroup.live.directorId);
    const following = liveSession?.kind === "group" && liveSession.group === liveGroup.code && !groupUnfollowed[liveGroup.code];
    elements.homeLive.innerHTML = `
      <button type="button" class="home-live" data-home-live="${escapeHtml(liveGroup.code)}">
        <span class="home-live-dot" aria-hidden="true"></span>
        <span class="home-live-copy"><strong>${escapeHtml(director?.name || "Alguien")} está dirigiendo</strong><small>${escapeHtml(liveGroup.name)} · en vivo</small></span>
        <span class="home-live-action">${following ? "Ver" : "Seguir"}</span>
      </button>`;
  } else {
    elements.homeLive.innerHTML = "";
  }

  const next = sortedListsForDisplay().find((list) => !isPastList(list));
  if (next) {
    const items = next.hymns.map((n) => hymns.find((h) => h.number === n)).filter(Boolean);
    const preview = items.length
      ? items.slice(0, 3).map((h, i) => `${i + 1}. ${h.title}`).join(" · ") + (items.length > 3 ? ` · +${items.length - 3}` : "")
      : "Todavía no tiene alabanzas.";
    elements.homeNext.innerHTML = `
      <p class="home-section">Tu próximo listado</p>
      <div class="home-card" data-home-open="${escapeHtml(next.id)}">
        <div class="home-card-top"><strong>${escapeHtml(displayListName(next))}</strong><small>${escapeHtml(formatListWhen(next))}</small></div>
        <p>${escapeHtml(preview)}</p>
        <div class="home-actions">
          ${items.length
            ? `<button type="button" class="primary" data-home-play="${escapeHtml(next.id)}">▶ Empezar</button>
               <button type="button" class="secondary" data-home-share="${escapeHtml(next.id)}">Compartir</button>`
            : `<button type="button" class="primary" data-home-open="${escapeHtml(next.id)}">+ Agregar alabanzas</button>`}
        </div>
      </div>`;
  } else {
    elements.homeNext.innerHTML = `
      <p class="home-section">Empieza aquí</p>
      <div class="home-card">
        <div class="home-card-top"><strong>Arma el listado del próximo culto</strong></div>
        <p>Elige las alabanzas, su tono y compártelo por WhatsApp o con tu grupo.</p>
        <div class="home-actions">
          <button type="button" class="primary" data-home="new-list">Crear listado</button>
          ${groupsState.length ? "" : `<button type="button" class="secondary" data-home="groups">Unirme a un grupo</button>`}
        </div>
      </div>`;
  }

  const recent = recentHymns().map((n) => hymns.find((h) => h.number === n)).filter(Boolean).slice(0, 6);
  elements.homeRecent.innerHTML = recent.length
    ? `<p class="home-section">Abiertas hace poco</p>
       <div class="home-chips">${recent.map((h) => `<button type="button" class="home-chip" data-home-hymn="${h.number}"><b>${h.number}</b> · ${escapeHtml(h.title)}</button>`).join("")}</div>`
    : "";
}

function onHomeClick(event) {
  const target = event.target.closest("button, [data-home-open]");
  if (!target || !elements.homeView.contains(target)) return;
  const { home, homeLive, homeOpen, homePlay, homeShare, homeHymn } = target.dataset;
  if (home === "new-list") return createNewList();
  if (home) return switchView(home);
  if (homeHymn) return openViewer(Number(homeHymn));
  if (homeLive) {
    if (groupUnfollowed[homeLive]) followGroupAgain(homeLive);
    groupScreen = { code: homeLive, listId: null, tab: "lists" };
    return switchView("groups");
  }
  const listId = homePlay || homeShare || homeOpen;
  if (!listId) return;
  activeListId = listId;
  persistLists();
  if (homePlay) return playActiveList();
  if (homeShare) {
    switchView("setlist");
    openListDetail(listId);
    return shareActiveList();
  }
  switchView("setlist");
  openListDetail(listId);
}

function switchView(view) {
  scheduleNavSync();
  const views = { home: elements.homeView, catalog: elements.catalogView, setlist: elements.setlistView, groups: elements.groupsView, settings: elements.settingsView };
  if (view === "groups") renderGroups();
  if (!views[view]) view = "home";
  if (view === "home") renderHome();
  Object.entries(views).forEach(([name, element]) => element.classList.toggle("active", name === view));
  elements.tabs.forEach((tab) => {
    const active = tab.dataset.view === view;
    tab.classList.toggle("active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  window.scrollTo({ top: 0 });
}

// ---------- Filtros del catálogo ----------

function matchesCatalogFilter(hymn) {
  if (!matchesCatalogCategory(hymn)) return false;
  if (catalogFilter === "originales") return !hymn.custom && !hymn.shared;
  if (catalogFilter === "nuevas") return Boolean(hymn.shared);
  if (catalogFilter === "mias") return Boolean(hymn.custom);
  return true;
}

// ---------- Tema (Ajustes) ----------

function currentThemeChoice() {
  const saved = readSetting(STORAGE_KEYS.theme, "auto");
  return saved === "light" || saved === "dark" ? saved : "auto";
}

function setTheme(choice) {
  if (choice === "light" || choice === "dark") {
    document.documentElement.dataset.theme = choice;
  } else {
    choice = "auto";
    delete document.documentElement.dataset.theme;
  }
  writeSetting(STORAGE_KEYS.theme, choice);
  updateThemeSwitch();
}

function updateThemeSwitch() {
  const choice = currentThemeChoice();
  elements.themeSwitch.querySelectorAll("[data-theme-choice]").forEach((button) => {
    const active = button.dataset.themeChoice === choice;
    button.classList.toggle("active", active);
    button.setAttribute("aria-checked", String(active));
  });
}

function createListObject(name, hymnNumbers) {
  const now = Date.now();
  return {
    id: `list-${now}-${Math.random().toString(36).slice(2, 8)}`,
    name: String(name || "Listado 1"),
    hymns: [...new Set(hymnNumbers.filter(Number.isInteger))],
    keys: {},
    notes: {},
    note: "",
    createdAt: now,
    updatedAt: now
  };
}

function loadSavedLists() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.savedLists);

    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      const sanitized = parsed.slice(0, MAX_LISTS).map((list, index) => ({
        id: typeof list.id === "string" && list.id ? list.id : `list-restored-${index}`,
        name: typeof list.name === "string" ? list.name : `Listado ${index + 1}`,
        hymns: Array.isArray(list.hymns)
          ? [...new Set(list.hymns.filter(Number.isInteger))]
          : [],
        createdAt: Number(list.createdAt) || Date.now(),
        updatedAt: Number(list.updatedAt) || Date.now(),
        date: validIsoDate(list.date),
        time: validTime(list.time),
        autoName: Boolean(list.autoName),
        note: typeof list.note === "string" ? list.note.slice(0, 300) : ""
      })).map((list, index) => ({
        ...list,
        keys: sanitizeListKeys(parsed[index].keys, list.hymns),
        notes: sanitizeListNotes(parsed[index].notes, list.hymns)
      }));

      const shouldRemoveAutomaticEmptyList =
        !localStorage.getItem(STORAGE_KEYS.emptyDefaultCleaned) &&
        sanitized.length === 1 &&
        sanitized[0].hymns.length === 0 &&
        ["mi listado", "listado 1"].includes(normalize(sanitized[0].name));

      if (shouldRemoveAutomaticEmptyList) {
        localStorage.setItem(STORAGE_KEYS.emptyDefaultCleaned, "true");
        return [];
      }

      return sanitized;
    }
  } catch (error) {
    console.warn("No fue posible leer los listados guardados.", error);
  }

  let legacyHymns = [];
  try {
    const parsedLegacy = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.legacySetlist) || "[]"
    );
    legacyHymns = Array.isArray(parsedLegacy)
      ? parsedLegacy.filter(Number.isInteger)
      : [];
  } catch {
    legacyHymns = [];
  }

  const legacyName =
    localStorage.getItem(STORAGE_KEYS.legacySetlistName) || "Mi listado";

  if (legacyHymns.length === 0 && normalize(legacyName) === "mi listado") {
    return [];
  }

  return [createListObject(legacyName, legacyHymns)];
}

function loadActiveListId(lists) {
  const storedId = localStorage.getItem(STORAGE_KEYS.activeListId);
  return lists.some((list) => list.id === storedId)
    ? storedId
    : lists[0]?.id || null;
}

function persistLists() {
  localStorage.setItem(STORAGE_KEYS.savedLists, JSON.stringify(savedLists));

  if (activeListId) {
    localStorage.setItem(STORAGE_KEYS.activeListId, activeListId);
  } else {
    localStorage.removeItem(STORAGE_KEYS.activeListId);
  }
}

function loadTransposeMap() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.transposeMap) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

function saveTransposeMap() {
  localStorage.setItem(STORAGE_KEYS.transposeMap, JSON.stringify(transposeMap));
}

function nextListName() {
  for (let number = 1; number <= MAX_LISTS; number += 1) {
    const candidate = `Listado ${number}`;
    if (!savedLists.some((list) => displayListName(list) === candidate)) {
      return candidate;
    }
  }
  return `Listado ${savedLists.length + 1}`;
}

// ---------- Fecha y hora de los listados ----------

const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function validIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "";
}

function validTime(value) {
  return /^\d{2}:\d{2}$/.test(String(value || "")) ? String(value) : "";
}

function listDateObject(list) {
  if (!list?.date) return null;
  const [year, month, day] = list.date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatTime12(time) {
  if (!time) return "";
  const [hours, minutes] = time.split(":").map(Number);
  const suffix = hours < 12 ? "a. m." : "p. m.";
  const hour12 = hours % 12 || 12;
  return `${hour12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

// "Alabanzas Domingo" (el día sale de la fecha elegida).
function autoListName(list) {
  const date = listDateObject(list);
  return date ? `Alabanzas ${WEEKDAYS[date.getDay()]}` : "Alabanzas";
}

// "Dom 23 nov 2026 · 10:00 a. m." — se muestra en pequeño debajo del nombre.
function formatListWhen(list) {
  const date = listDateObject(list);
  const parts = [];
  if (date) {
    const sameYear = date.getFullYear() === new Date().getFullYear();
    parts.push(`${WEEKDAYS[date.getDay()].slice(0, 3)} ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}${sameYear ? "" : ` ${date.getFullYear()}`}`);
  }
  if (list?.time) parts.push(formatTime12(list.time));
  return parts.join(" · ");
}

function isPastList(list) {
  return Boolean(list.date) && list.date < todayIso();
}

// Primero los próximos servicios (por fecha y hora), luego los que no tienen fecha y al final los pasados.
function sortedListsForDisplay() {
  const rank = (list) => (!list.date ? 1 : isPastList(list) ? 2 : 0);
  return [...savedLists].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank) return byRank;
    const keyA = `${a.date || ""} ${a.time || "99:99"}`;
    const keyB = `${b.date || ""} ${b.time || "99:99"}`;
    return rank(a) === 2 ? keyB.localeCompare(keyA) : keyA.localeCompare(keyB);
  });
}

function updateActiveListWhen() {
  const activeList = getActiveList();
  if (!activeList) return;
  activeList.date = validIsoDate(elements.setlistDate.value);
  activeList.time = validTime(elements.setlistTime.value);
  if (activeList.autoName) {
    activeList.name = autoListName(activeList);
    elements.setlistName.value = activeList.name;
  }
  activeList.updatedAt = Date.now();
  persistLists();
  elements.activeListTitle.textContent = displayListName(activeList);
  elements.saveStatus.textContent = "Cambios guardados automáticamente.";
  renderSavedListsGrid();
  updateViewerAddButton();
}

// ---------- Buscar y agregar alabanzas desde el listado ----------

function renderListSearch() {
  const list = getActiveList();
  const query = normalize(elements.listSearchInput.value.trim());
  const box = elements.listSearchResults;
  if (!list || !query) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }
  const matches = hymns.filter((hymn) =>
    String(hymn.number).startsWith(query) ||
    normalize(hymn.title).includes(query) ||
    normalize(hymn.artist || "").includes(query)
  ).slice(0, 8);

  box.classList.remove("hidden");
  if (!matches.length) {
    box.innerHTML = '<p class="list-search-empty">No se encontraron alabanzas.</p>';
    return;
  }
  box.innerHTML = "";
  matches.forEach((hymn) => {
    const added = list.hymns.includes(hymn.number);
    const row = document.createElement("button");
    row.type = "button";
    row.className = `list-search-row${added ? " added" : ""}`;
    row.disabled = added;
    row.innerHTML = `
      <span class="hymn-number">${hymn.custom ? "P" : hymn.number}</span>
      <span class="list-search-copy">
        <strong>${escapeHtml(hymn.title)}</strong>
        ${hymn.artist ? `<small>${escapeHtml(hymn.artist)}</small>` : ""}
      </span>
      <span class="list-search-add">${added ? "✓ En el listado" : "+ Agregar"}</span>
    `;
    row.addEventListener("click", () => {
      addToActiveList(hymn.number);
    });
    box.appendChild(row);
  });
}

function displayListName(list) {
  return list?.name?.trim() || "Listado sin nombre";
}

function normalize(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.remove("hidden");
  clearTimeout(showToast.timeoutId);
  showToast.timeoutId = setTimeout(() => {
    elements.toast.classList.add("hidden");
  }, 2600);
}

function updateConnectionState() {
  const online = navigator.onLine;
  elements.connectionState.textContent = online ? "En línea" : "Sin conexión";
  elements.connectionState.classList.toggle("offline", !online);
}

async function installApp() {
  if (!deferredInstallPrompt) {
    showToast("Abre el menú del navegador y elige “Agregar a pantalla de inicio”.");
    return;
  }

  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  elements.installButton.classList.add("hidden");
}

function showIosInstallHintWhenNeeded() {
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone;

  if (isIos && !isStandalone) {
    elements.installButton.classList.remove("hidden");
    elements.installButton.addEventListener(
      "click",
      () => showToast("En Safari: Compartir → Agregar a pantalla de inicio."),
      { once: true }
    );
  }
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  try {
    const registration = await navigator.serviceWorker.register("sw.js");

    if (registration.waiting) {
      showUpdateAvailable(registration.waiting);
    }

    registration.addEventListener("updatefound", () => {
      const newWorker = registration.installing;
      if (!newWorker) return;

      newWorker.addEventListener("statechange", () => {
        if (
          newWorker.state === "installed" &&
          navigator.serviceWorker.controller
        ) {
          showUpdateAvailable(newWorker);
        }
      });
    });

    // Solo se recarga al actualizar. La primera vez que se instala el modo sin conexión no hace falta,
    // y recargar haría perder lo que abrió un enlace (unirse a un grupo, un listado compartido…).
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  } catch (error) {
    console.error("No se pudo registrar el modo sin conexión:", error);
  }
}

function showUpdateAvailable(worker) {
  waitingServiceWorker = worker;
  elements.updateBanner.classList.remove("hidden");
}

init();
