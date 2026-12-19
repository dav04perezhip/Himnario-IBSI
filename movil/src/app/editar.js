// Agregar una alabanza nueva (para todos) o corregir una que ya existe.
// Con ?mine=1 (o abriendo una de "Mis alabanzas") es para la persona: se guarda solo en su teléfono
// y desde aquí mismo la puede enviar al desarrollador para que la agregue al himnario.
// Se pega la canción con los acordes en la línea de arriba; abajo se ve al instante cómo va a quedar,
// con el mismo aspecto que la alabanza abierta.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  InputAccessoryView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { hymnByNumber, useCatalog } from "../lib/catalog";
import { transposeKey } from "../lib/chords";
import { bodyAsChordPro, buildHymn, detectedKey, markSection, splitTitleLine, stripHeader, withSectionLabels } from "../lib/importer";
import {
  deletePublishedHymn,
  isAdminNow,
  publishNewHymn,
  revertToOriginal,
  saveHymnChanges,
  signInAdmin
} from "../lib/admin";
import { readJson, writeJson } from "../lib/store";
import { deleteMine, getMine, saveMine, sendMineToDeveloper } from "../lib/mine";
import { settingsStore } from "../lib/settings";
import { useTheme } from "../lib/theme";
import { showToast } from "../lib/toast";
import { HymnPreview } from "../components/Viewer";
import { Button } from "../components/ui";
import { confirmSheet, showSheet } from "../components/Sheet";

const DRAFT_KEYS = { new: "ibsi-app-hymn-draft-v1", "mine-new": "ibsi-app-mine-draft-v1" };
const ACCESSORY_ID = "hymn-sections";
const SECTIONS = [
  ["Estrofa", "Estrofa"],
  ["Coro", "Coro"],
  ["Pre-coro", "Pre-coro"],
  ["Puente", "Puente"],
  ["Intro", "Intro"],
  ["Final", "Final"],
  ["Nota", "Nota"],
  ["Sin nombre", "Sin etiqueta"],
  ["Unir con la de arriba", ""]
];
const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" });

export default function HymnEditor() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { number, mine: mineParam } = useLocalSearchParams();
  useCatalog();
  const existing = number ? hymnByNumber(number) : null;
  const kind = existing
    ? existing.mine ? "mine" : existing.shared ? "shared" : "original"
    : mineParam ? "mine-new" : "new";
  const forMe = kind === "mine" || kind === "mine-new";
  const DRAFT_KEY = DRAFT_KEYS[kind];
  const sentAt = kind === "mine" ? getMine(existing.number)?.sentAt : 0;

  const [title, setTitle] = useState(existing?.title || "");
  const [artist, setArtist] = useState(existing?.artist || "");
  const [key, setKey] = useState(existing?.originalKey || "");
  const [text, setText] = useState(() => (existing ? withSectionLabels(stripHeader(existing.cho)) : ""));
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [shift, setShift] = useState(0);
  const [mode, setMode] = useState("write");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const draftLoaded = useRef(!DRAFT_KEY);

  // Borrador de una alabanza nueva: si se sale sin publicar, se recupera al volver.
  useEffect(() => {
    if (!DRAFT_KEY) return;
    readJson(DRAFT_KEY, null).then((draft) => {
      if (draft && (draft.title || draft.text)) {
        setTitle(draft.title || "");
        setArtist(draft.artist || "");
        setKey(draft.key || "");
        setText(draft.text || "");
        showToast("Se recuperó lo que estabas escribiendo.");
      }
      draftLoaded.current = true;
    });
  }, [DRAFT_KEY]);

  useEffect(() => {
    if (!DRAFT_KEY || !draftLoaded.current) return undefined;
    const timer = setTimeout(() => writeJson(DRAFT_KEY, { title, artist, key, text }), 600);
    return () => clearTimeout(timer);
  }, [DRAFT_KEY, title, artist, key, text]);

  const body = useMemo(() => bodyAsChordPro(text), [text]);
  const shownKey = detectedKey(key, body);
  const preferFlats = /^[A-G]b/.test(shownKey) || /\[[A-G]b/.test(body);
  const preview = body ? { title: title.trim(), artist: artist.trim(), cho: body, preferFlats } : null;

  const onChangeText = (value) => {
    setError(null);
    // Si se pegó "Título - Artista" en la primera línea, se llenan esos campos.
    if (!title.trim()) {
      const found = splitTitleLine(value);
      if (found) {
        setTitle(found.title);
        if (!artist.trim()) setArtist(found.artist);
        setText(found.text);
        return;
      }
    }
    setText(value);
  };

  const mark = (label) => {
    const result = markSection(text, selection.start, label);
    setText(result.text);
    setSelection({ start: result.caret, end: result.caret });
    if (label === "" && result.first) showToast("Esta es la primera parte: solo se quitó su nombre.");
  };

  const askPin = () =>
    new Promise((resolve) => {
      showSheet({
        title: "Clave de administrador",
        message: "Solo los administradores pueden publicar para todos. Escríbela una vez y se queda guardada en este teléfono.",
        inputs: [{ key: "pin", label: "Clave", secure: true, autoCapitalize: "none", maxLength: 64 }],
        confirmLabel: "Entrar",
        onConfirm: async ({ pin }) => {
          await signInAdmin(pin);
          resolve(true);
        },
        onCancel: () => resolve(false)
      });
    });

  // Mis alabanzas: se guarda en el teléfono. Devuelve el número o null si falta algo.
  const saveForMe = async () => {
    const result = buildHymn({ title, artist, key, text });
    if (result.error) {
      setError(result.error);
      setMode("write");
      return null;
    }
    const saved = saveMine(result.hymn, kind === "mine" ? existing.number : null);
    if (DRAFT_KEY) await writeJson(DRAFT_KEY, null);
    return saved;
  };

  const leaveTo = (saved) => {
    if (kind === "mine-new") router.replace(`/alabanza/${saved}`);
    else router.back();
  };

  const sendToDeveloper = async () => {
    if (busy) return;
    const saved = await saveForMe();
    if (!saved) return;
    showSheet({
      title: "Enviar al desarrollador",
      message:
        "La revisa y, si está bien, la agrega al himnario para que la tengan todos. Mientras tanto, ya está guardada en tu teléfono.",
      inputs: [
        { key: "from", label: "Tu nombre (opcional)", value: settingsStore.get().myName || "", maxLength: 40 },
        { key: "note", label: "Algo que quieras decirle (opcional)", placeholder: "Ej.: La cantamos en Navidad", maxLength: 200 }
      ],
      confirmLabel: "Enviar",
      onConfirm: async ({ from, note }) => {
        setBusy(true);
        try {
          await sendMineToDeveloper(saved, { from: from.trim(), note: note.trim() });
          showToast("¡Enviada! Gracias. Cuando se agregue, les aparecerá a todos.");
          leaveTo(saved);
        } finally {
          setBusy(false);
        }
      },
      onCancel: () => leaveTo(saved)
    });
  };

  const save = async () => {
    if (busy) return;
    if (forMe) {
      const saved = await saveForMe();
      if (!saved) return;
      showToast(kind === "mine-new" ? "Guardada en Mis alabanzas." : "Cambios guardados.");
      leaveTo(saved);
      return;
    }
    const result = buildHymn({ title, artist, key, text });
    if (result.error) {
      setError(result.error);
      setMode("write");
      return;
    }
    if (!isAdminNow()) {
      const ok = await askPin();
      if (!ok) return;
      await new Promise((r) => setTimeout(r, 350));
    }
    setBusy(true);
    try {
      if (kind === "new") {
        const newNumber = await publishNewHymn(result.hymn);
        await writeJson(DRAFT_KEY, null);
        showToast(`Publicada como alabanza ${newNumber}. Les llega a todos.`);
        router.replace(`/alabanza/${newNumber}`);
      } else {
        await saveHymnChanges(existing, result.hymn);
        showToast("Cambios guardados para todos.");
        router.back();
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (kind === "mine") {
      confirmSheet({
        title: `¿Eliminar “${existing.title}”?`,
        message: "Se borra de tu teléfono y de tus listados.",
        confirmLabel: "Sí, eliminar",
        onConfirm: () => {
          deleteMine(existing.number);
          showToast("Alabanza eliminada.");
          router.dismissTo("/alabanzas");
        }
      });
    } else if (kind === "shared") {
      confirmSheet({
        title: `¿Eliminar “${existing.title}”?`,
        message: "Se quita para todos. Las alabanzas que van después cambian de número.",
        confirmLabel: "Sí, eliminar",
        onConfirm: async () => {
          await deletePublishedHymn(existing);
          showToast("Alabanza eliminada.");
          router.dismissTo("/");
        }
      });
    } else if (kind === "original" && existing.fixed) {
      confirmSheet({
        title: "¿Volver a la original?",
        message: `Se quitan las correcciones de la alabanza ${existing.number} para todos.`,
        confirmLabel: "Sí, volver a la original",
        onConfirm: async () => {
          await revertToOriginal(existing);
          showToast("Alabanza devuelta a la original.");
          router.back();
        }
      });
    }
  };

  const headerTitle = {
    new: "Agregar alabanza",
    "mine-new": "Nueva alabanza",
    mine: "Editar alabanza"
  }[kind] || `Corregir ${existing.number}`;
  const saveLabel = kind === "new" ? "Publicar" : "Guardar";
  const chips = (
    <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {SECTIONS.map(([label, value]) => (
        <Pressable
          key={label}
          onPress={() => mark(value)}
          style={({ pressed }) => [
            styles.chip,
            { backgroundColor: value ? t.surfaceSoft : "transparent", borderColor: t.border },
            pressed && { opacity: 0.6 }
          ]}
        >
          <Text style={[styles.chipText, { color: value ? t.primaryText : t.muted }]}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );

  const keyBar = (
    <View style={[styles.previewHead, { borderColor: t.border }]}>
      <Text style={[styles.previewTitle, { color: t.text }]}>Así se verá</Text>
      <View style={styles.keyControls}>
        <Pressable onPress={() => setShift((s) => Math.max(-11, s - 1))} style={[styles.keyButton, { backgroundColor: t.surfaceSoft }]}>
          <Text style={[styles.keyButtonText, { color: t.primaryText }]}>−</Text>
        </Pressable>
        <Text style={[styles.keyText, { color: t.text }]}>{shownKey ? transposeKey(shownKey, shift, preferFlats) : "—"}</Text>
        <Pressable onPress={() => setShift((s) => Math.min(11, s + 1))} style={[styles.keyButton, { backgroundColor: t.surfaceSoft }]}>
          <Text style={[styles.keyButtonText, { color: t.primaryText }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.background }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen
        options={{
          title: headerTitle,
          headerRight: () => (
            <Pressable onPress={save} disabled={busy} hitSlop={10} style={{ paddingHorizontal: 10, opacity: busy ? 0.5 : 1 }}>
              <Text style={{ color: t.onPrimary, fontSize: 17, fontWeight: "800" }}>{busy ? "…" : saveLabel}</Text>
            </Pressable>
          )
        }}
      />

      <View style={[styles.segment, { backgroundColor: t.surfaceSoft }]}>
        {[["write", "✏️ Escribir"], ["preview", "👁 Vista previa"]].map(([value, label]) => (
          <Pressable key={value} onPress={() => setMode(value)} style={[styles.segmentItem, mode === value && { backgroundColor: t.surface }]}>
            <Text style={[styles.segmentText, { color: mode === value ? t.text : t.muted }]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {mode === "preview" ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
          {keyBar}
          <View style={styles.previewBody}>
            {preview ? (
              <HymnPreview hymn={preview} shift={shift} />
            ) : (
              <Text style={[styles.hint, { color: t.muted }]}>Todavía no hay letra. Ve a “Escribir” y pega la canción.</Text>
            )}
          </View>
        </ScrollView>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: 40 + insets.bottom }]}>
          <TextInput
            style={[styles.input, styles.titleInput, { backgroundColor: t.surface, color: t.text, borderColor: error && !title.trim() ? "#d43c3c" : t.border }]}
            value={title}
            onChangeText={(v) => {
              setError(null);
              setTitle(v);
            }}
            placeholder="Título"
            placeholderTextColor={t.muted}
            maxLength={100}
          />
          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1, backgroundColor: t.surface, color: t.text, borderColor: t.border }]}
              value={artist}
              onChangeText={setArtist}
              placeholder="Artista (opcional)"
              placeholderTextColor={t.muted}
              maxLength={100}
            />
            <TextInput
              style={[styles.input, styles.keyInput, { backgroundColor: t.surface, color: t.text, borderColor: t.border }]}
              value={key}
              onChangeText={(v) => setKey(v.replace(/\s/g, ""))}
              placeholder={shownKey || "Tono"}
              placeholderTextColor={t.muted}
              maxLength={4}
              autoCapitalize="characters"
              autoCorrect={false}
            />
          </View>

          <Text style={[styles.label, { color: t.text }]}>Letra con acordes</Text>
          <Text style={[styles.hint, { color: t.muted }]}>
            Pégala como en LaCuerda.net: los acordes en la línea de arriba de la letra. Para nombrar una parte, pon el cursor en ella y toca Coro, Estrofa…
          </Text>
          {Platform.OS !== "ios" ? chips : null}
          <TextInput
            style={[
              styles.input,
              styles.textArea,
              { backgroundColor: t.surface, color: t.text, borderColor: error && !body ? "#d43c3c" : t.border, fontFamily: MONO }
            ]}
            value={text}
            onChangeText={onChangeText}
            selection={selection}
            onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
            placeholder={"G           C          D\nMajestad, adora a su majestad"}
            placeholderTextColor={t.muted}
            multiline
            scrollEnabled={false}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            textAlignVertical="top"
            inputAccessoryViewID={ACCESSORY_ID}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}

          {preview ? (
            <View style={[styles.inlinePreview, { borderColor: t.border, backgroundColor: t.background }]}>
              {keyBar}
              <View style={styles.previewBody}>
                <HymnPreview hymn={preview} shift={shift} />
              </View>
            </View>
          ) : null}

          {forMe ? (
            <>
              <Button label="Guardar para mí" onPress={save} disabled={busy} style={{ marginTop: 16 }} />
              <Button
                label={busy ? "Enviando…" : sentAt ? "Enviar otra vez al desarrollador" : "Enviar al desarrollador"}
                kind="soft"
                onPress={sendToDeveloper}
                disabled={busy}
                style={{ marginTop: 10 }}
              />
              <Text style={[styles.hint, { color: t.muted, textAlign: "center" }]}>
                {sentAt
                  ? "Ya la enviaste. Si la cambiaste, puedes enviarla otra vez."
                  : "“Guardar para mí” la deja solo en tu teléfono. Si la envías, el desarrollador la revisa y la agrega para todos."}
              </Text>
            </>
          ) : (
            <Button label={busy ? "Guardando…" : kind === "new" ? "Publicar para todos" : "Guardar cambios para todos"} onPress={save} disabled={busy} style={{ marginTop: 16 }} />
          )}
          {kind === "mine" ? <Button label="Eliminar esta alabanza" kind="danger" onPress={remove} style={{ marginTop: 10 }} /> : null}
          {kind === "shared" || (kind === "original" && existing?.fixed) ? (
            <Button
              label={kind === "shared" ? "Eliminar esta alabanza" : "Volver a la original"}
              kind="danger"
              onPress={remove}
              style={{ marginTop: 10 }}
            />
          ) : null}
        </ScrollView>
      )}

      {Platform.OS === "ios" ? (
        <InputAccessoryView nativeID={ACCESSORY_ID}>
          <View style={[styles.accessory, { backgroundColor: t.surface, borderColor: t.border }]}>{chips}</View>
        </InputAccessoryView>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: "row", borderRadius: 14, padding: 4, margin: 12, marginBottom: 4 },
  segmentItem: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: "center" },
  segmentText: { fontSize: 15, fontWeight: "800" },
  content: { padding: 12, gap: 10 },
  row: { flexDirection: "row", gap: 10 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16 },
  titleInput: { fontSize: 19, fontWeight: "700" },
  keyInput: { width: 78, textAlign: "center", fontWeight: "800" },
  label: { fontSize: 16, fontWeight: "800", marginTop: 6 },
  hint: { fontSize: 13, lineHeight: 18 },
  textArea: { minHeight: 220, fontSize: 14, lineHeight: 20 },
  chips: { gap: 8, paddingVertical: 6, paddingHorizontal: 2 },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 14, fontWeight: "800" },
  accessory: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  error: { color: "#d43c3c", fontSize: 14, fontWeight: "700" },
  inlinePreview: { borderWidth: 1, borderRadius: 16, overflow: "hidden", marginTop: 6 },
  previewHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth
  },
  previewTitle: { fontSize: 15, fontWeight: "800" },
  keyControls: { flexDirection: "row", alignItems: "center", gap: 10 },
  keyButton: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  keyButtonText: { fontSize: 20, fontWeight: "800" },
  keyText: { fontSize: 17, fontWeight: "900", minWidth: 34, textAlign: "center" },
  previewBody: { padding: 14 }
});
