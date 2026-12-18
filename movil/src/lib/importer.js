// Agregar o corregir alabanzas: la misma conversión que la web (chordpro.js y el importador de app.js).
// Se pega la canción con los acordes en la línea de arriba (como en LaCuerda.net) y se convierte al
// formato del himnario, con el acorde entre corchetes justo antes de la sílaba: [G]Majes[C]tad.
import { groupStanzas, parse } from "./chords";

const SECTION_WORDS =
  "coro|puente|pre-?coro|precoro|intro|introducci[oó]n|final|estribillo|verso|estrofa|interludio|outro|instrumental|solo|tag|coda";
const SECTION_PREFIX = new RegExp(`^\\s*((?:${SECTION_WORDS})(?:\\s*\\d+)?\\s*:)\\s*`, "i");
const VERSE_LABEL = /^(estrofa|verso)\s*(\d+)?$/i;
const CHORD_RE =
  /^\(?[A-G](?:#|b)?(?:maj|min|m|M|dim|aug|sus|add|º|°|\+|-)?[0-9]*(?:\([^)]*\))?(?:(?:sus|add|maj|M|b|#)?[0-9]+)*(?:\/[A-G](?:#|b)?)?\)?$/;
const IGNORABLE_TOKEN = /^(\||\/|-+|x\d+|\(x\d+\)|\d+x|\.+|:|%)$/i;

// Línea que es el nombre de una parte: "Coro", "Estrofa 2", "Nota", "Sin etiqueta"…
export const SECTION_LABEL_LINE =
  /^\s*(?:coro|puente|pre-?coro|precoro|intro|introducci[oó]n|final|estribillo|verso|estrofa|interludio|outro|instrumental|solo|tag|coda|nota|sin\s+etiqueta|sin\s+nombre)(?:\s*\d+)?\s*:?\s*(?:\(?x\s*\d+\)?)?\s*$/i;

function isChordToken(token) {
  return CHORD_RE.test(token);
}

export function isChordLine(line) {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  const meaningful = tokens.filter((t) => !IGNORABLE_TOKEN.test(t));
  if (!meaningful.length) return false;
  return meaningful.every(isChordToken);
}

function chordPositions(line) {
  const positions = [];
  const re = /\S+/g;
  let match;
  while ((match = re.exec(line))) {
    if (isChordToken(match[0])) positions.push({ column: match.index, chord: match[0].replace(/^\(|\)$/g, "") });
  }
  return positions;
}

function mergeChordsIntoLyric(chordLine, lyricLine) {
  const positions = chordPositions(chordLine);
  let lyric = lyricLine.replace(/\s+$/, "");
  const lastColumn = positions.length ? positions[positions.length - 1].column : 0;
  if (lyric.length < lastColumn) lyric = lyric.padEnd(lastColumn, " ");
  for (let i = positions.length - 1; i >= 0; i -= 1) {
    const { column, chord } = positions[i];
    lyric = `${lyric.slice(0, column)}[${chord}]${lyric.slice(column)}`;
  }
  return lyric.replace(/\s+$/, "");
}

function chordLineOnly(chordLine) {
  return chordPositions(chordLine).map((p) => `[${p.chord}]`).join(" ");
}

export function fromChordsOverLyrics(text) {
  const lines = String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .replace(/\u00a0/g, " ")
    .split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].replace(/\s+$/, "");
    const next = lines[i + 1] !== undefined ? lines[i + 1].replace(/\s+$/, "") : undefined;
    // "Intro:  G   D/F#   Em   C"  →  etiqueta + línea de acordes
    const labelled = SECTION_PREFIX.exec(line);
    if (labelled && isChordLine(line.slice(labelled[0].length))) {
      out.push(labelled[1].trim());
      out.push(chordLineOnly(line.slice(labelled[0].length)));
      continue;
    }
    if (isChordLine(line)) {
      if (next !== undefined && next.trim() && !isChordLine(next)) {
        out.push(mergeChordsIntoLyric(line, next));
        i += 1;
      } else {
        out.push(chordLineOnly(line));
      }
      continue;
    }
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function looksLikeChordPro(text) {
  return /\[[A-G][^\]]*\]/.test(text) && !text.split("\n").some(isChordLine);
}

export function firstChord(choText) {
  const match = /\[([A-G][#b]?m?)/.exec(String(choText || "").replace(/^\s*\{[^}]*\}\s*$/gm, ""));
  return match ? match[1] : "";
}

export function stripHeader(cho) {
  return String(cho || "").replace(/^\s*\{(?:title|artist|key|flats)\s*:[^}]*\}\s*\n/gim, "").trim();
}

export function stringify(meta, body) {
  const header = [];
  if (meta.title) header.push(`{title: ${meta.title}}`);
  if (meta.artist) header.push(`{artist: ${meta.artist}}`);
  if (meta.key) header.push(`{key: ${meta.key}}`);
  if (meta.flats) header.push("{flats: true}");
  return `${header.join("\n")}\n\n${body.trim()}\n`;
}

// Para editar: se escriben las divisiones (Estrofa, Coro, Final…) en el texto para poder cambiarlas.
export function withSectionLabels(source) {
  const parsed = parse(source);
  const out = [];
  groupStanzas(parsed.lines).forEach((group) => {
    if (out.length) out.push("");
    let label = group.label;
    if (group.kind === "verse" && VERSE_LABEL.test(label)) label = label.replace(/\s*\d+$/, "");
    if (group.noLabel) out.push("Sin etiqueta");
    else if (label && !group.hideLabel && !(group.kind === "note" && !group.explicit)) out.push(label);
    group.lines.forEach((line) => {
      out.push(line.segments.map((s) => `${s.chord !== null ? `[${s.chord}]` : ""}${s.text}`).join(""));
    });
  });
  return out.join("\n");
}

// Lo que se escribió en el cuadro, ya en el formato del himnario (sin encabezado).
export function bodyAsChordPro(raw) {
  if (!String(raw || "").trim()) return "";
  return looksLikeChordPro(raw) ? stripHeader(raw) : fromChordsOverLyrics(raw);
}

export function detectedKey(typedKey, body) {
  const typed = String(typedKey || "").trim();
  if (typed) return typed.charAt(0).toUpperCase() + typed.slice(1);
  return firstChord(body);
}

// Si la primera línea pegada parece "Título - Artista", se usa para rellenar los campos.
export function splitTitleLine(text) {
  const lines = String(text || "").replace(/\r/g, "").split("\n");
  const first = (lines[0] || "").trim();
  if (!first || isChordLine(first)) return null;
  const match = /^(.+?)\s+[-–—]\s+(.+)$/.exec(first);
  if (!match || first.length >= 90 || !/^\s*$/.test(lines[1] || "")) return null;
  return { title: match[1].trim(), artist: match[2].trim(), text: lines.slice(1).join("\n").replace(/^\s*\n/, "") };
}

// Arma la alabanza lista para guardar, o dice qué falta.
export function buildHymn({ title, artist, key, text }) {
  const cleanTitle = String(title || "").trim();
  const body = bodyAsChordPro(text);
  if (!cleanTitle) return { error: "Escribe el título de la alabanza.", field: "title" };
  if (!body) return { error: "Pega la letra con los acordes.", field: "text" };
  if (!/\[[^\]]+\]/.test(body)) {
    return { error: "No se encontraron acordes. Revisa que los acordes estén en la línea de arriba de la letra.", field: "text" };
  }
  const cleanArtist = String(artist || "").trim();
  const originalKey = detectedKey(key, body) || "C";
  const preferFlats = /^[A-G]b/.test(originalKey) || /\[[A-G]b/.test(body);
  const cho = stringify({ title: cleanTitle, artist: cleanArtist, key: originalKey, flats: preferFlats }, body);
  return { hymn: { title: cleanTitle, artist: cleanArtist, originalKey, preferFlats, cho } };
}

// Marca la parte donde está el cursor (Estrofa, Coro, Puente…). Devuelve el texto nuevo y dónde
// queda el cursor. Igual que en la web:
// - Si el cursor está en una etiqueta (o justo debajo de una), la cambia.
// - Si no, pone la etiqueta en la línea del cursor; si es a mitad de un bloque, lo parte en dos.
// - "" (Unir con la de arriba) borra el nombre de esa parte y la une con la de arriba.
export function markSection(text, caret, label) {
  const lines = String(text || "").replace(/\r/g, "").split("\n");
  let row = String(text || "").slice(0, caret).split("\n").length - 1;
  while (row < lines.length - 1 && !lines[row].trim()) row += 1;
  // En la letra de una línea con acordes arriba: la parte empieza en la línea de los acordes.
  if (row > 0 && !isChordLine(lines[row] || "") && isChordLine(lines[row - 1])) row -= 1;

  let labelRow = -1;
  if (SECTION_LABEL_LINE.test(lines[row] || "")) labelRow = row;
  else if (row > 0 && SECTION_LABEL_LINE.test(lines[row - 1])) labelRow = row - 1;
  else if (row > 1 && !lines[row - 1].trim() && SECTION_LABEL_LINE.test(lines[row - 2])) labelRow = row - 2;

  let focusRow;
  let first = false;
  if (label === "") {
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
    while (top < lines.length && !lines[top].trim()) lines.splice(top, 1);
    while (top > 0 && !lines[top - 1].trim()) {
      lines.splice(top - 1, 1);
      top -= 1;
    }
    first = top === 0;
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
  const next = lines.join("\n");
  const position = lines.slice(0, Math.max(0, focusRow)).join("\n").length + (focusRow > 0 ? 1 : 0);
  return { text: next, caret: position, first };
}
