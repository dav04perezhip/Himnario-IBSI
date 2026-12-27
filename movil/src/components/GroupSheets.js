// Ventanitas para unirse a un grupo o crear uno.
import { router } from "expo-router";
import { createGroup, joinGroup } from "../lib/groups";
import { settingsStore } from "../lib/settings";
import { showSheet } from "./Sheet";

export function openJoinSheet(prefill = "") {
  showSheet({
    title: "Unirme a un grupo",
    message: "Escribe el código de 6 letras que te dio el administrador.",
    inputs: [
      { key: "code", label: "Código", value: prefill, placeholder: "ABC123", maxLength: 6, autoCapitalize: "characters", big: true, transform: (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "") },
      { key: "name", label: "Tu nombre", value: settingsStore.get().myName, placeholder: "Ej.: Ana", maxLength: 40, autoCapitalize: "words" }
    ],
    confirmLabel: "Unirme",
    onConfirm: async ({ code, name }) => {
      const joined = await joinGroup(code, name);
      router.push(`/grupo/${joined}`);
    }
  });
}

export function openCreateSheet() {
  showSheet({
    title: "Crear un grupo",
    message: "Tú serás el administrador principal: diriges y decides quién más puede dirigir. Todos los del grupo pueden crear listados y agregar o quitar alabanzas.",
    inputs: [
      { key: "group", label: "Nombre del grupo", placeholder: "Ej.: Alabanza IBSI", maxLength: 60 },
      { key: "name", label: "Tu nombre", value: settingsStore.get().myName, placeholder: "Ej.: David", maxLength: 40, autoCapitalize: "words" }
    ],
    confirmLabel: "Crear grupo",
    onConfirm: async ({ group, name }) => {
      const code = await createGroup(group, name);
      router.push(`/grupo/${code}`);
    }
  });
}
