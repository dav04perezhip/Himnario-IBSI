// Nuevo listado del grupo: se toca el día en el calendario (los días que ya pasaron salen en gris),
// se elige la hora y, si se quiere, una nota ("Cena del Señor"). El nombre se arma solo:
// "Alabanzas Domingo 20 de diciembre".
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { createGroupList } from "../../../lib/groups";
import { formatLongDate, formatTime12 } from "../../../lib/lists";
import { useTheme } from "../../../lib/theme";
import { showToast } from "../../../lib/toast";
import { Button } from "../../../components/ui";

const WEEK = ["D", "L", "M", "M", "J", "V", "S"];
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const QUICK_TIMES = ["09:00", "10:00", "11:00", "17:00", "18:00", "19:00"];
const QUICK_NOTES = ["Cena del Señor", "Acción de gracias", "Bautismos", "Culto especial", "Jóvenes"];
const MONTHS_AHEAD = 12;

function isoDay(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function todayParts() {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate(), iso: isoDay(now.getFullYear(), now.getMonth(), now.getDate()) };
}

// Las semanas del mes: null para los huecos antes del día 1 y después del último.
function monthWeeks(y, m) {
  const first = new Date(y, m, 1).getDay();
  const total = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

function shiftTime(time, minutes) {
  const [h, m] = time.split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function nextSunday(today) {
  const d = new Date(today.y, today.m, today.d);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return { iso: isoDay(d.getFullYear(), d.getMonth(), d.getDate()), y: d.getFullYear(), m: d.getMonth() };
}

export default function NewGroupList() {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  const { code } = useLocalSearchParams();
  const today = useMemo(() => todayParts(), []);
  const firstPick = useMemo(() => nextSunday(today), [today]);
  const [date, setDate] = useState(firstPick.iso);
  const [view, setView] = useState({ y: firstPick.y, m: firstPick.m });
  const [time, setTime] = useState("10:00");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const name = `Alabanzas ${formatLongDate(date)}`;
  const monthIndex = (view.y - today.y) * 12 + (view.m - today.m);
  const canPrev = monthIndex > 0;
  const canNext = monthIndex < MONTHS_AHEAD;
  const moveMonth = (delta) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  const create = async () => {
    if (busy) return;
    setBusy(true);
    const id = await createGroupList(String(code), { name, date, time: time || "", note: note.trim() });
    setBusy(false);
    if (!id) {
      showToast("No se pudo crear. Revisa tu internet.");
      return;
    }
    router.replace(`/grupo/${code}/listado/${id}`);
  };

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: "Nuevo listado" }} />

      <Text style={styles.label}>¿Qué día?</Text>
      <View style={styles.calendar}>
        <View style={styles.monthRow}>
          <Pressable onPress={() => canPrev && moveMonth(-1)} disabled={!canPrev} hitSlop={8} style={[styles.monthArrow, !canPrev && styles.off]} accessibilityLabel="Mes anterior">
            <Text style={styles.monthArrowText}>‹</Text>
          </Pressable>
          <Text style={styles.monthName}>{MONTHS[view.m]} {view.y}</Text>
          <Pressable onPress={() => canNext && moveMonth(1)} disabled={!canNext} hitSlop={8} style={[styles.monthArrow, !canNext && styles.off]} accessibilityLabel="Mes siguiente">
            <Text style={styles.monthArrowText}>›</Text>
          </Pressable>
        </View>
        <View style={styles.week}>
          {WEEK.map((w, i) => (
            <Text key={i} style={[styles.weekDay, i === 0 && styles.sundayText]}>{w}</Text>
          ))}
        </View>
        {monthWeeks(view.y, view.m).map((week, wi) => (
          <View key={wi} style={styles.week}>
            {week.map((day, di) => {
              if (!day) return <View key={di} style={styles.cell} />;
              const iso = isoDay(view.y, view.m, day);
              const past = iso < today.iso;
              const active = iso === date;
              const isToday = iso === today.iso;
              return (
                <Pressable
                  key={di}
                  disabled={past}
                  onPress={() => setDate(iso)}
                  style={[styles.cell, styles.dayCell, isToday && styles.todayCell, active && styles.activeCell]}
                  accessibilityLabel={formatLongDate(iso)}
                  accessibilityState={{ selected: active, disabled: past }}
                >
                  <Text style={[styles.dayText, di === 0 && styles.sundayText, past && styles.pastText, active && styles.activeText]}>{day}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <Text style={styles.label}>¿A qué hora?</Text>
      <View style={styles.timeRow}>
        <Pressable onPress={() => setTime(shiftTime(time || "10:00", -15))} style={styles.timeStep} accessibilityLabel="15 minutos antes">
          <Text style={styles.timeStepText}>−</Text>
        </Pressable>
        <Text style={styles.timeBig}>{time ? formatTime12(time) : "Sin hora"}</Text>
        <Pressable onPress={() => setTime(shiftTime(time || "10:00", 15))} style={styles.timeStep} accessibilityLabel="15 minutos después">
          <Text style={styles.timeStepText}>＋</Text>
        </Pressable>
      </View>
      <View style={styles.chips}>
        {QUICK_TIMES.map((q) => (
          <Pressable key={q} onPress={() => setTime(q)} style={[styles.chip, time === q && styles.chipActive]}>
            <Text style={[styles.chipText, time === q && styles.activeText]}>{formatTime12(q)}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => setTime("")} style={[styles.chip, !time && styles.chipActive]}>
          <Text style={[styles.chipText, !time && styles.activeText]}>Sin hora</Text>
        </Pressable>
      </View>

      <Text style={styles.label}>Nota (opcional)</Text>
      <View style={styles.chips}>
        {QUICK_NOTES.map((q) => (
          <Pressable key={q} onPress={() => setNote(note === q ? "" : q)} style={[styles.chip, note === q && styles.chipActive]}>
            <Text style={[styles.chipText, note === q && styles.activeText]}>{q}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        style={styles.input}
        value={note}
        onChangeText={setNote}
        maxLength={60}
        placeholder="O escribe otra: Ej.: Culto de Navidad"
        placeholderTextColor={t.muted}
      />

      <Text style={styles.label}>Así se verá</Text>
      <View style={styles.preview}>
        <Text style={styles.previewTitle}>{name}</Text>
        {note.trim() ? <Text style={styles.previewNote}>✦ {note.trim()}</Text> : null}
        <Text style={styles.previewMeta}>{[time ? formatTime12(time) : "", "0 alabanzas"].filter(Boolean).join(" · ")}</Text>
      </View>

      <Button label={busy ? "Creando…" : "Crear listado"} onPress={create} disabled={busy} style={{ marginTop: 18 }} />
    </ScrollView>
  );
}

function makeStyles(t) {
  return StyleSheet.create({
    content: { padding: 16, paddingBottom: 60 },
    label: { color: t.muted, fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5, marginTop: 18, marginBottom: 8 },
    calendar: { backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 18, padding: 12 },
    monthRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
    monthArrow: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: t.surfaceSoft },
    monthArrowText: { color: t.primaryText, fontSize: 26, fontWeight: "800", marginTop: -3 },
    monthName: { flex: 1, textAlign: "center", color: t.text, fontSize: 18, fontWeight: "900" },
    off: { opacity: 0.3 },
    week: { flexDirection: "row" },
    weekDay: { flex: 1, textAlign: "center", color: t.muted, fontSize: 12, fontWeight: "800", paddingVertical: 6 },
    cell: { flex: 1, aspectRatio: 1, margin: 2 },
    dayCell: { alignItems: "center", justifyContent: "center", borderRadius: 12 },
    todayCell: { borderWidth: 1.5, borderColor: t.accent },
    activeCell: { backgroundColor: t.primary, borderColor: t.primary },
    dayText: { color: t.text, fontSize: 16, fontWeight: "800" },
    sundayText: { color: t.primaryText },
    pastText: { color: t.muted, opacity: 0.4, fontWeight: "500" },
    activeText: { color: "#fff" },
    timeRow: { flexDirection: "row", alignItems: "center", gap: 12 },
    timeStep: { width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: t.surfaceSoft },
    timeStepText: { color: t.primaryText, fontSize: 24, fontWeight: "800" },
    timeBig: { flex: 1, textAlign: "center", color: t.text, fontSize: 30, fontWeight: "900" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
    chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
    chipActive: { backgroundColor: t.primary, borderColor: t.primary },
    chipText: { color: t.text, fontSize: 14, fontWeight: "700" },
    input: { marginTop: 10, backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: t.text },
    preview: { padding: 14, borderRadius: 14, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderStyle: "dashed" },
    previewTitle: { color: t.text, fontSize: 17, fontWeight: "800" },
    previewNote: { color: t.dark ? t.accent : "#8a6a1f", fontSize: 14, fontWeight: "800", marginTop: 3 },
    previewMeta: { color: t.muted, fontSize: 13, marginTop: 4 }
  });
}
