// Lectura del formato de alabanzas y transposición de acordes.
// Es la misma lógica de la versión web (chordpro.js y app.js), sin la parte de dibujar en la página.
//
// Cada alabanza guarda el acorde entre corchetes justo antes de la sílaba donde se toca:
//   [G]Majes[C]tad, a[D]dora a su ma[G]jestad

const SECTION_WORDS =
  "coro|puente|pre-?coro|precoro|intro|introducci[oó]n|final|estribillo|verso|estrofa|interludio|outro|instrumental|solo|tag|coda";
const SECTION_LINE = new RegExp(`^\\s*(?:${SECTION_WORDS})(?:\\s*\\d+)?\\s*:?\\s*(?:\\(?x\\s*\\d+\\)?)?\\s*$`, "i");
const SECTION_PREFIX = new RegExp(`^\\s*((?:${SECTION_WORDS})(?:\\s*\\d+)?\\s*:)\\s*`, "i");
const NOTE_LINE = /^\s*nota\s*:?\s*$/i;
const NO_LABEL_LINE = /^\s*sin\s+(?:etiqueta|nombre)\s*$/i;
const VERSE_LABEL = /^(estrofa|verso)\s*(\d+)?$/i;

export const SHARP_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const FLAT_NOTES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const NOTE_INDEX = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4,
  F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8,
  A: 9, "A#": 10, Bb: 10, B: 11
};

// ---------- Lectura ----------

export function parse(source) {
  const meta = {};
  const lines = [];

  String(source || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .forEach((raw) => {
      const directive = /^\s*\{\s*([a-z_]+)\s*:\s*(.*?)\s*\}\s*$/i.exec(raw);
      if (directive) {
        const name = directive[1].toLowerCase();
        if (name === "comment" || name === "c" || name === "section") {
          lines.push({ type: "section", text: directive[2] });
        } else {
          meta[name] = directive[2];
        }
        return;
      }

      if (!raw.trim()) {
        lines.push({ type: "empty" });
        return;
      }

      let text = raw.replace(/\s+$/, "");
      const plain = text.replace(/\[[^\]]*\]/g, "");

      if ((SECTION_LINE.test(plain) || NOTE_LINE.test(plain) || NO_LABEL_LINE.test(plain)) && !/\[/.test(text)) {
        lines.push({ type: "section", text: plain.trim() });
        return;
      }

      // "CORO: letra…", también con acordes pegados a la etiqueta.
      const prefix = SECTION_PREFIX.exec(plain);
      if (prefix) {
        let consumed = 0;
        let index = 0;
        let movedChords = "";
        while (index < text.length && consumed < prefix[0].length) {
          if (text[index] === "[") {
            const close = text.indexOf("]", index);
            if (close < 0) break;
            movedChords += text.slice(index, close + 1);
            index = close + 1;
            continue;
          }
          index += 1;
          consumed += 1;
        }
        lines.push({ type: "section", text: prefix[1].trim() });
        text = movedChords + text.slice(index);
        if (!text.trim()) return;
      }

      lines.push({ type: "lyric", segments: splitSegments(text) });
    });

  while (lines.length && lines[0].type === "empty") lines.shift();
  while (lines.length && lines[lines.length - 1].type === "empty") lines.pop();
  const compact = lines.filter(
    (line, index) => !(line.type === "empty" && lines[index - 1]?.type === "empty")
  );
  return { meta, lines: compact };
}

function splitSegments(text) {
  const segments = [];
  const re = /\[([^\]]*)\]/g;
  let last = 0;
  let pendingChord = null;
  let match;
  while ((match = re.exec(text))) {
    const before = text.slice(last, match.index);
    if (before || pendingChord !== null) segments.push({ chord: pendingChord, text: before });
    pendingChord = match[1].trim();
    last = re.lastIndex;
  }
  const rest = text.slice(last);
  if (rest || pendingChord !== null) segments.push({ chord: pendingChord, text: rest });
  return segments;
}

// Agrupa las líneas en bloques (Estrofa 1, Coro, Puente…), igual que la versión web.
export function groupStanzas(lines) {
  const groups = [];
  let current = { label: "", lines: [] };
  const close = () => {
    if (current.lines.length || current.label) groups.push(current);
    current = { label: "", lines: [] };
  };

  lines.forEach((line) => {
    if (line.type === "empty") {
      if (current.lines.length) close();
    } else if (line.type === "section") {
      close();
      current.label = line.text.replace(/:\s*$/, "").trim();
      current.explicit = true;
    } else {
      current.lines.push(line);
    }
  });
  close();

  const lineText = (l) => l.segments.map((s) => s.text).join("");
  const hasLyrics = (group) => group.lines.some((l) => lineText(l).trim());
  groups.forEach((group) => {
    const startsWithNota = group.lines.length && /^\s*nota\b/i.test(lineText(group.lines[0]));
    if (NO_LABEL_LINE.test(group.label)) {
      group.noLabel = true;
      group.hideLabel = true;
      return;
    }
    if (/^nota$/i.test(group.label)) {
      group.kind = "note";
      if (startsWithNota) group.hideLabel = true;
    } else if (!group.label && startsWithNota) {
      group.kind = "note";
    }
  });
  const lyricGroups = groups.filter((g) => hasLyrics(g) && g.kind !== "note");
  const lastLyric = lyricGroups[lyricGroups.length - 1];
  const autoVerses = lyricGroups.length >= 2 || lyricGroups.some((g) => g.explicit);
  let verse = 0;
  groups.forEach((group) => {
    if (/^(coro|estribillo)/i.test(group.label)) group.kind = "chorus";
    const verseLabel = VERSE_LABEL.exec(group.label);
    if (verseLabel) {
      verse = verseLabel[2] ? Number(verseLabel[2]) : verse + 1;
      group.label = `${verseLabel[1].charAt(0).toUpperCase()}${verseLabel[1].slice(1).toLowerCase()} ${verse}`;
      group.kind = "verse";
      return;
    }
    if (group.label || group.kind === "note" || !hasLyrics(group) || !autoVerses) return;
    if (group === lastLyric && group.lines.length === 1 && lyricGroups.length >= 3) {
      group.label = "Final";
      return;
    }
    verse += 1;
    group.label = `Estrofa ${verse}`;
    group.kind = "verse";
  });
  const seen = new Set();
  groups.forEach((group) => {
    const key = group.label.toLowerCase();
    if (group.noLabel) return;
    if (!group.lines.length && seen.has(key)) group.repeat = true;
    if (group.lines.length) seen.add(key);
  });
  return groups;
}

// Parte una línea en "palabras" (que no se pueden cortar al pasar a la siguiente fila),
// y cada palabra en piezas { chord, text } con el acorde arriba de su sílaba.
export function lineToWords(segments, showChords = true) {
  const hasLyrics = segments.some((s) => s.text.trim());
  const hasChords = showChords && segments.some((s) => s.chord);
  const words = [];
  let word = null;
  const addPiece = (chord, text) => {
    if (!word) {
      word = [];
      words.push(word);
    }
    word.push({ chord: chord || "", text });
  };

  segments.forEach((segment) => {
    const parts = segment.text.split(/( +)/);
    let chord = showChords ? segment.chord : null;
    if (!parts.length || (parts.length === 1 && parts[0] === "")) {
      if (chord) {
        addPiece(chord, "");
        if (!hasLyrics) word = null;
      }
      return;
    }
    parts.forEach((part) => {
      if (/^ +$/.test(part)) {
        if (chord) {
          addPiece(chord, "");
          chord = null;
        }
        word = null;
        return;
      }
      if (part === "" && !chord) return;
      addPiece(chord, part);
      chord = null;
    });
  });

  return { words, hasLyrics, hasChords };
}

// Solo la letra, sin acordes (para el modo cantante, más adelante).
export function lyricsOnly(source) {
  return String(source || "")
    .split("\n")
    .map((line) => line.replace(/\[[^\]]*\]/g, ""))
    .filter((line, i, all) => line.trim() || !all[i - 1] || all[i - 1].trim())
    .join("\n");
}

// ---------- Transposición ----------

export function transposeNote(root, accidental, shift, preferFlats) {
  const source = `${root}${accidental}`;
  const index = NOTE_INDEX[source];
  if (index === undefined) return source;
  const nextIndex = (index + shift + 120) % 12;
  const useFlats = accidental === "b" || (accidental !== "#" && preferFlats);
  return (useFlats ? FLAT_NOTES : SHARP_NOTES)[nextIndex];
}

export function transposeChordToken(token, shift, preferFlats) {
  if (!shift) return token;
  const plain = token.replace(/^[([{¡¿]+/, "").replace(/[)\]},.;:!?]+$/, "");
  if (/^[A-G]{2,}$/.test(plain)) {
    return token.replace(/[A-G]/g, (root) => transposeNote(root, "", shift, preferFlats));
  }
  return token.replace(/(^|[-–—/(])([A-G])([#b]?)/g, (match, separator, root, accidental) => {
    return `${separator}${transposeNote(root, accidental, shift, preferFlats)}`;
  });
}

export function transposeKey(key, shift, preferFlats) {
  const match = /^([A-G])([#b]?)(.*)$/.exec(String(key || ""));
  if (!match) return key;
  const [, root, accidental, suffix] = match;
  return `${transposeNote(root, accidental, shift, preferFlats)}${suffix}`;
}

export function formatShift(shift) {
  if (!shift) return "Original";
  return `${shift > 0 ? "+" : ""}${shift}`;
}
