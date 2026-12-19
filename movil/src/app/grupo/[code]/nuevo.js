// Nuevo listado del grupo: se toca el día (los próximos 7), se elige la hora y el nombre
// se llena solo ("Alabanzas Domingo 20 de diciembre"). Se puede cambiar el nombre si se quiere.
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { createGroupList } from "../../../lib/groups";
import { formatLongDate, formatTime12 } from "../../../lib/lists";
import { useTheme } from "../../../lib/theme";
import { showToast } from "../../../lib/toast";
import { Button } from "../../../components/ui";

const SHORT_DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const QUICK_TIMES = ["09:00", "10:00", "11:00", "17:00", "18:00", "19:00"];

function isoDay(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function nextSevenDays() {
  const today = new Date();
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    return { iso: isoDay(d), short: i === 0 ? "Hoy" : i === 1 ? "Mañana" : SHORT_DAYS[d.getDay()], day: d.getDate(), sunday: d.getDay() === 0 };
  });
}

function shiftTime(time, minutes) {
  const [h, m] = time.split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export default function NewGroupList() {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  const { code } = useLocalSearchParams();
  const days = useMemo(() => nextSevenDays(), []);
  const [date, setDate] = useState(() => (days.find((d) => d.sunday) || days[0]).iso);
  const [time, setTime] = useState("10:00");
  const [customName, setCustomName] = useState(null); // null = nombre automático
  const [busy, setBusy] = useState(false);

  const autoName = `Alabanzas ${formatLongDate(date)}`;
  const name = customName ?? autoName;

  const create = async () => {
    if (busy) return;
    setBusy(true);
    const id = await createGroupList(String(code), { name: name.trim() || autoName, date, time: time || "" });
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
      <View style={styles.days}>
        {days.map((d) => {
          const active = d.iso === date;
          return (
            <Pressable key={d.iso} onPress={() => setDate(d.iso)} style={[styles.day, active && styles.dayActive]} accessibilityState={{ selected: active }}>
              <Text style={[styles.dayShort, active && styles.dayTextActive]}>{d.short}</Text>
              <Text style={[styles.dayNumber, active && styles.dayTextActive]}>{d.day}</Text>
            </Pressable>
          );
        })}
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
            <Text style={[styles.chipText, time === q && styles.dayTextActive]}>{formatTime12(q)}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => setTime("")} style={[styles.chip, !time && styles.chipActive]}>
          <Text style={[styles.chipText, !time && styles.dayTextActive]}>Sin hora</Text>
        </Pressable>
      </View>

      <Text style={styles.label}>Nombre del listado</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setCustomName}
        maxLength={80}
        placeholder={autoName}
        placeholderTextColor={t.muted}
      />
      {customName !== null && customName !== autoName ? (
        <Pressable onPress={() => setCustomName(null)} hitSlop={8}>
          <Text style={styles.reset}>Usar el nombre automático</Text>
        </Pressable>
      ) : null}

      <View style={styles.preview}>
        <Text style={styles.previewTitle}>{name.trim() || autoName}</Text>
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
    days: { flexDirection: "row", gap: 6 },
    day: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 14, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
    dayActive: { backgroundColor: t.primary, borderColor: t.primary },
    dayShort: { color: t.muted, fontSize: 12, fontWeight: "700" },
    dayNumber: { color: t.text, fontSize: 20, fontWeight: "900", marginTop: 2 },
    dayTextActive: { color: "#fff" },
    timeRow: { flexDirection: "row", alignItems: "center", gap: 12 },
    timeStep: { width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: t.surfaceSoft },
    timeStepText: { color: t.primaryText, fontSize: 24, fontWeight: "800" },
    timeBig: { flex: 1, textAlign: "center", color: t.text, fontSize: 30, fontWeight: "900" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
    chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
    chipActive: { backgroundColor: t.primary, borderColor: t.primary },
    chipText: { color: t.text, fontSize: 14, fontWeight: "700" },
    input: { backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: t.text },
    reset: { color: t.primaryText, fontWeight: "700", marginTop: 8 },
    preview: { marginTop: 18, padding: 14, borderRadius: 14, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderStyle: "dashed" },
    previewTitle: { color: t.text, fontSize: 17, fontWeight: "800" },
    previewMeta: { color: t.muted, fontSize: 13, marginTop: 4 }
  });
}
