// La alabanza abierta: letra con acordes arriba, tono, tamaño de letra, paso entre las alabanzas
// del listado, notas y (en vivo) las señales del director.
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, Vibration, View } from "react-native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatShift, groupStanzas, lineToWords, parse, transposeChordToken, transposeKey } from "../lib/chords";
import { FONT_MAX, FONT_MIN, setFontScale, useSettings } from "../lib/settings";
import { GestureDetector, usePinchGesture } from "react-native-gesture-handler";
import { sendSignal, signalStore, useSignal } from "../lib/groups";
import { useTheme } from "../lib/theme";

export const DIRECTOR_SIGNALS = [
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

export function Viewer({ hymn, shift, onShift, nav, note, singer, director, follower, onWriteSignal }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const savedScale = useSettings((s) => s.fontScale);
  // Pellizcar la letra la agranda o la achica; se guarda al soltar.
  const [pinchScale, setPinchScale] = useState(null);
  const scale = pinchScale ?? savedScale;
  const pinchBase = useRef(1);
  const pinchLast = useRef(null);
  const pinch = usePinchGesture({
    runOnJS: true,
    onActivate: () => {
      pinchBase.current = savedScale;
      pinchLast.current = savedScale;
    },
    onUpdate: (event) => {
      const raw = pinchBase.current * event.scale;
      const next = Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(raw * 20) / 20));
      if (next !== pinchLast.current) {
        pinchLast.current = next;
        setPinchScale(next);
      }
    },
    onDeactivate: () => {
      if (pinchLast.current !== null) setFontScale(pinchLast.current);
      pinchLast.current = null;
      setPinchScale(null);
    }
  });
  const keepAwake = useSettings((s) => s.keepAwake);
  const vibrate = useSettings((s) => s.vibrate);
  const styles = useMemo(() => makeStyles(theme, scale), [theme, scale]);
  const stanzas = useMemo(() => groupStanzas(parse(hymn?.cho).lines), [hymn]);
  const scrollRef = useRef(null);
  const stanzaY = useRef({});
  const stanzaRefs = useRef({});
  const contentRef = useRef(null);
  const signal = useSignal();
  const signalId = signal?.signal?.id || null;
  // Ids de señales que ya pasaron a pequeño / cuyo resaltado ya terminó.
  const [miniId, setMiniId] = useState(null);
  const [fadedId, setFadedId] = useState(null);
  const bannerMini = Boolean(signalId) && miniId === signalId;
  const s = signal?.signal;
  const highlight =
    s && s.kind === "section" && fadedId !== signalId && Number.isInteger(s.section) && (!s.hymn || s.hymn === hymn?.number)
      ? s.section
      : -1;

  // Pantalla encendida mientras hay una alabanza abierta (Ajustes → Pantalla).
  useEffect(() => {
    if (!keepAwake) return undefined;
    activateKeepAwakeAsync("viewer").catch(() => {});
    return () => {
      Promise.resolve()
        .then(() => deactivateKeepAwake("viewer"))
        .catch(() => {});
    };
  }, [keepAwake]);

  const number = hymn?.number;
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    // Una señal de otra alabanza ya no sirve aquí.
    const current = signalStore.get();
    if (current?.signal?.hymn && current.signal.hymn !== number) signalStore.set(null);
  }, [number]);

  // Señal nueva: aviso grande unos segundos; con una parte de la letra, además se va hasta ahí.
  const own = Boolean(signal?.own);
  const sectionTarget = highlight;
  useEffect(() => {
    if (!signalId) return undefined;
    const timer = setTimeout(() => setMiniId(signalId), own ? 1500 : 4000);
    const fade = setTimeout(() => setFadedId(signalId), 3500);
    if (!own) {
      if (vibrate) Vibration.vibrate([0, 120, 60, 120]);
      if (sectionTarget >= 0) {
        // Se mide en el momento (la letra pudo cambiar de tamaño) y se deja la parte debajo del aviso.
        const node = stanzaRefs.current[sectionTarget];
        const go = (y) => setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, y - 100), animated: true }), 50);
        if (node && contentRef.current) {
          try {
            node.measureLayout(contentRef.current, (x, y) => go(y), () => go(stanzaY.current[sectionTarget] || 0));
          } catch {
            go(stanzaY.current[sectionTarget] || 0);
          }
        }
      }
    }
    return () => {
      clearTimeout(timer);
      clearTimeout(fade);
    };
    // Solo cuando llega una señal nueva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signalId]);

  if (!hymn) return null;

  const chord = (value) => transposeChordToken(value, shift, hymn.preferFlats);
  const key = transposeKey(hymn.originalKey, shift, hymn.preferFlats);
  const showBanner = (director || follower) && signal;

  const tapStanza = (index, group) => {
    if (!director) return;
    const name = group.label && !group.hideLabel ? group.label : firstWords(group);
    sendSignal({ kind: "section", label: name, section: index });
  };

  return (
    <View style={styles.screen}>
      {!singer ? (
        <View style={styles.toolbar}>
          <ToolButton styles={styles} label="−" onPress={() => onShift(shift - 1)} disabled={shift <= -11} hint="Bajar medio tono" />
          <View style={styles.keyBox}>
            <Text style={styles.keyText}>{key}</Text>
            <Text style={styles.shiftText}>{formatShift(shift)}</Text>
          </View>
          <ToolButton styles={styles} label="+" onPress={() => onShift(shift + 1)} disabled={shift >= 11} hint="Subir medio tono" />
          <ToolButton styles={styles} label="↺" onPress={() => onShift(0)} disabled={!shift} hint="Volver al tono original" />
        </View>
      ) : null}

      {director ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.signalBar} contentContainerStyle={styles.signalBarContent}>
          {DIRECTOR_SIGNALS.map((s) => (
            <Pressable key={s.label} style={({ pressed }) => [styles.signalChip, styles[`kind_${s.kind}`], pressed && styles.pressed]} onPress={() => sendSignal(s)}>
              <Text style={styles.signalChipText}>{s.label}</Text>
            </Pressable>
          ))}
          <Pressable style={({ pressed }) => [styles.signalChip, pressed && styles.pressed]} onPress={onWriteSignal}>
            <Text style={styles.signalChipText}>✎ Escribir…</Text>
          </Pressable>
        </ScrollView>
      ) : null}

      <GestureDetector gesture={pinch}>
      <View style={styles.lyricsArea} collapsable={false}>
      <ScrollView ref={scrollRef} contentContainerStyle={[styles.sheet, { paddingBottom: 150 + insets.bottom }]}>
        <View ref={contentRef} collapsable={false}>
        <Text style={styles.title}>
          {hymn.custom || hymn.mine ? "" : <Text style={styles.titleNumber}>{hymn.number}. </Text>}
          {hymn.title}
        </Text>
        {hymn.artist ? <Text style={styles.artist}>{hymn.artist}</Text> : null}
        {note ? (
          <View style={styles.noteBox}>
            <Text style={styles.noteText}>📝 {note}</Text>
          </View>
        ) : null}
        {director ? <Text style={styles.directorHint}>Toca una parte de la letra para llevar a todos ahí.</Text> : null}

        {stanzas.map((group, index) => (
          <View
            key={index}
            collapsable={false}
            ref={(el) => {
              stanzaRefs.current[index] = el;
            }}
            onLayout={(event) => {
              stanzaY.current[index] = event.nativeEvent.layout.y;
            }}
          >
          <Pressable
            disabled={!director}
            onPress={() => tapStanza(index, group)}
            style={[
              styles.stanza,
              group.kind === "chorus" && styles.chorus,
              group.kind === "note" && styles.note,
              highlight === index && styles.highlight
            ]}
          >
            {group.label && !group.hideLabel ? (
              <Text style={styles.label}>{group.repeat ? `${group.label} (otra vez)` : group.label}</Text>
            ) : null}
            {group.lines.map((line, lineIndex) => (
              <Line key={lineIndex} segments={line.segments} chord={chord} styles={styles} showChords={!singer} />
            ))}
          </Pressable>
          </View>
        ))}
        </View>
      </ScrollView>
      {pinchScale !== null ? (
        <View pointerEvents="none" style={styles.zoomPill}>
          <Text style={styles.zoomText}>{Math.round(pinchScale * 100)}%</Text>
        </View>
      ) : null}
      </View>
      </GestureDetector>

      {nav ? (
        <View style={[styles.navBar, { paddingBottom: 8 + insets.bottom }]}>
          <Text style={styles.navInfo} numberOfLines={1}>
            <Text style={styles.navCount}>{nav.index + 1} de {nav.total}</Text> · {nav.name}
          </Text>
          <View style={styles.navRow}>
            <Pressable
              style={({ pressed }) => [styles.navButton, !nav.prev && styles.toolDisabled, pressed && styles.pressed]}
              disabled={!nav.prev}
              onPress={() => nav.onGo(nav.prev)}
              accessibilityLabel={nav.prev ? `Anterior: ${nav.prevName}` : "No hay anterior"}
            >
              <Text style={styles.navArrow}>‹</Text>
              <View style={styles.navCopy}>
                <Text style={styles.navLabel}>Anterior</Text>
                <Text style={styles.navTitle} numberOfLines={1}>{nav.prev ? nav.prevName : "—"}</Text>
              </View>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.navButton, styles.navButtonNext, !nav.next && styles.toolDisabled, pressed && styles.pressed]}
              disabled={!nav.next}
              onPress={() => nav.onGo(nav.next)}
              accessibilityLabel={nav.next ? `Siguiente: ${nav.nextName}` : "No hay siguiente"}
            >
              <View style={[styles.navCopy, { alignItems: "flex-end" }]}>
                <Text style={styles.navLabel}>Siguiente</Text>
                <Text style={[styles.navTitle, { textAlign: "right" }]} numberOfLines={1}>{nav.next ? nav.nextName : "—"}</Text>
              </View>
              <Text style={styles.navArrow}>›</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {showBanner ? (
        <Pressable
          onPress={() => signalStore.set(null)}
          style={[styles.banner, styles[`banner_${signal.signal.kind}`], bannerMini && styles.bannerMini, { top: director ? 112 : 66 }]}
        >
          {!bannerMini ? (
            <Text style={styles.bannerCaption}>{signal.own ? "Enviaste" : signal.signal.kind === "section" ? "Vamos a" : "Director"}</Text>
          ) : null}
          <Text style={[styles.bannerText, bannerMini && styles.bannerTextMini]} numberOfLines={2}>{signal.signal.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// La letra tal como se verá en la alabanza (mismos colores, tamaños y acordes), para la vista previa
// mientras se escribe o corrige una alabanza.
export function HymnPreview({ hymn, shift = 0 }) {
  const theme = useTheme();
  const scale = useSettings((s) => s.fontScale);
  const styles = useMemo(() => makeStyles(theme, scale), [theme, scale]);
  const stanzas = useMemo(() => groupStanzas(parse(hymn?.cho).lines), [hymn]);
  if (!hymn) return null;
  const chord = (value) => transposeChordToken(value, shift, hymn.preferFlats);
  return (
    <View>
      {hymn.title ? <Text style={styles.title}>{hymn.title}</Text> : null}
      {hymn.artist ? <Text style={styles.artist}>{hymn.artist}</Text> : null}
      {stanzas.map((group, index) => (
        <View
          key={index}
          style={[styles.stanza, group.kind === "chorus" && styles.chorus, group.kind === "note" && styles.note]}
        >
          {group.label && !group.hideLabel ? (
            <Text style={styles.label}>{group.repeat ? `${group.label} (otra vez)` : group.label}</Text>
          ) : null}
          {group.lines.map((line, lineIndex) => (
            <Line key={lineIndex} segments={line.segments} chord={chord} styles={styles} showChords />
          ))}
        </View>
      ))}
    </View>
  );
}

function firstWords(group) {
  const line = group.lines.find((l) => l.segments.some((s) => s.text.trim()));
  const words = line ? line.segments.map((s) => s.text).join("").trim() : "";
  const short = words.replace(/\s+/g, " ").slice(0, 28);
  return `“${short}${words.length > 28 ? "…" : ""}”`;
}

function ToolButton({ styles, label, onPress, disabled, hint, small }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={hint}
      hitSlop={6}
      style={({ pressed }) => [styles.toolButton, disabled && styles.toolDisabled, pressed && styles.pressed]}
    >
      <Text style={[styles.toolLabel, small && styles.toolLabelSmall]}>{label}</Text>
    </Pressable>
  );
}

// Una línea: cada palabra se mantiene junta; cada sílaba lleva su acorde encima.
function Line({ segments, chord, styles, showChords }) {
  const { words, hasLyrics, hasChords } = lineToWords(segments, showChords);
  if (!hasLyrics && !hasChords) return null;
  return (
    <View style={[styles.line, !hasLyrics && styles.chordsOnly]}>
      {words.map((word, w) => (
        <View key={w} style={styles.word}>
          {word.map((piece, p) => {
            const last = p === word.length - 1;
            return (
              <View key={p}>
                {hasChords ? (
                  <Text style={[styles.chord, piece.chord ? styles.chordGap : null]}>{piece.chord ? chord(piece.chord) : " "}</Text>
                ) : null}
                {hasLyrics ? <Text style={styles.lyric}>{piece.text}{last ? " " : ""}</Text> : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function makeStyles(t, scale) {
  const size = 17 * scale;
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.background },
    lyricsArea: { flex: 1 },
    zoomPill: {
      position: "absolute",
      alignSelf: "center",
      top: "40%",
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: "rgba(0,0,0,0.72)"
    },
    zoomText: { color: "#fff", fontSize: 20, fontWeight: "800" },
    toolbar: {
      flexShrink: 0,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 8,
      paddingHorizontal: 10,
      backgroundColor: t.surface,
      borderBottomColor: t.border,
      borderBottomWidth: 1
    },
    toolButton: {
      minWidth: 40,
      height: 40,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: t.surfaceSoft,
      paddingHorizontal: 8
    },
    pressed: { opacity: 0.6 },
    toolDisabled: { opacity: 0.35 },
    toolLabel: { fontSize: 20, fontWeight: "700", color: t.primaryText },
    toolLabelSmall: { fontSize: 15 },
    keyBox: { minWidth: 64, alignItems: "center" },
    keyText: { fontSize: 20, fontWeight: "800", color: t.chord },
    shiftText: { fontSize: 11, color: t.muted },
    signalBar: { flexGrow: 0, flexShrink: 0, backgroundColor: t.surface, borderBottomColor: t.border, borderBottomWidth: 1 },
    signalBarContent: { paddingHorizontal: 10, paddingVertical: 8, gap: 8 },
    signalChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: t.surfaceSoft },
    kind_part: { backgroundColor: "rgba(47,111,214,0.18)" },
    kind_play: { backgroundColor: "rgba(31,138,91,0.18)" },
    kind_alert: { backgroundColor: "rgba(212,60,60,0.18)" },
    signalChipText: { color: t.text, fontWeight: "700", fontSize: 14 },
    sheet: { padding: 18 },
    title: { fontSize: 22 * Math.min(scale, 1.4), fontWeight: "800", color: t.text },
    titleNumber: { color: t.primaryText },
    artist: { color: t.muted, marginTop: 4, fontSize: 14 },
    noteBox: { marginTop: 12, padding: 10, borderRadius: 10, backgroundColor: t.chorus },
    noteText: { color: t.text, fontSize: 15 },
    directorHint: { color: t.muted, fontSize: 13, marginTop: 8 },
    stanza: { marginTop: 18, borderRadius: 6 },
    chorus: { borderLeftWidth: 4, borderLeftColor: t.accent, backgroundColor: t.chorus, paddingLeft: 12, paddingVertical: 8 },
    note: { opacity: 0.75 },
    highlight: { backgroundColor: "rgba(47,111,214,0.22)" },
    label: { fontSize: 12, fontWeight: "800", letterSpacing: 1, textTransform: "uppercase", color: t.muted, marginBottom: 4 },
    line: { flexDirection: "row", flexWrap: "wrap", marginBottom: 4 },
    chordsOnly: { gap: 14 },
    word: { flexDirection: "row" },
    chord: { fontSize: size * 0.92, fontWeight: "800", color: t.chord, lineHeight: size * 1.25 },
    chordGap: { paddingRight: 6 },
    lyric: { fontSize: size, color: t.text, lineHeight: size * 1.4 },
    navBar: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      paddingTop: 6,
      paddingHorizontal: 10,
      backgroundColor: t.surface,
      borderTopColor: t.border,
      borderTopWidth: 1
    },
    navInfo: { fontSize: 12, color: t.muted, textAlign: "center", marginBottom: 6 },
    navCount: { fontWeight: "800", color: t.text },
    navRow: { flexDirection: "row", gap: 8 },
    navButton: {
      flex: 1, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 50,
      paddingHorizontal: 10, borderRadius: 14, backgroundColor: t.surfaceSoft
    },
    navButtonNext: { justifyContent: "flex-end" },
    navArrow: { fontSize: 28, color: t.primaryText, fontWeight: "700", marginTop: -4 },
    navCopy: { flex: 1, minWidth: 0 },
    navLabel: { fontSize: 11, color: t.muted, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4 },
    navTitle: { fontSize: 14, color: t.text, fontWeight: "800" },
    banner: {
      position: "absolute",
      left: 20,
      right: 20,
      paddingVertical: 16,
      paddingHorizontal: 18,
      borderRadius: 18,
      alignItems: "center",
      backgroundColor: "#2f6fd6",
      shadowColor: "#000",
      shadowOpacity: 0.3,
      shadowRadius: 12,
      elevation: 8
    },
    banner_part: { backgroundColor: "#2f6fd6" },
    banner_section: { backgroundColor: "#2f6fd6" },
    banner_play: { backgroundColor: "#1f8a5b" },
    banner_alert: { backgroundColor: "#d43c3c" },
    banner_text: { backgroundColor: "#b86e12" },
    bannerMini: { left: undefined, right: 12, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, opacity: 0.92 },
    bannerCaption: { color: "rgba(255,255,255,0.85)", fontSize: 13, fontWeight: "700", textTransform: "uppercase", letterSpacing: 1 },
    bannerText: { color: "#fff", fontSize: 28, fontWeight: "900", textAlign: "center" },
    bannerTextMini: { fontSize: 14, fontWeight: "800" }
  });
}
