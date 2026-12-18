// Colores de la versión web (styles.css), en claro y oscuro según el teléfono.
import { Appearance, useColorScheme } from "react-native";
import { useSettings } from "./settings";

const light = {
  dark: false,
  background: "#f3f5f3",
  surface: "#ffffff",
  surfaceSoft: "#e8efed",
  text: "#182523",
  muted: "#61706d",
  primary: "#123f46",
  primaryText: "#0f5560",
  onPrimary: "#ffffff",
  accent: "#d9b765",
  border: "#d7dfdc",
  chord: "#075e6a",
  chorus: "rgba(217, 183, 101, 0.14)",
  live: "#d43c3c"
};

const dark = {
  dark: true,
  background: "#0e1615",
  surface: "#17211f",
  surfaceSoft: "#1f2c2a",
  text: "#e8efed",
  muted: "#9aa9a6",
  primary: "#123f46",
  primaryText: "#8fd3dc",
  onPrimary: "#ffffff",
  accent: "#e0c27a",
  border: "#2a3836",
  chord: "#6fd0dd",
  chorus: "rgba(224, 194, 122, 0.12)",
  live: "#e05555"
};

// Ajustes → Apariencia: Automático (como el teléfono), Claro u Oscuro.
export function useTheme() {
  const system = useColorScheme();
  const mode = useSettings((s) => s.theme || "auto");
  const scheme = mode === "auto" ? system : mode;
  return scheme === "dark" ? dark : light;
}

// También el teclado y los controles del sistema siguen la elección.
export function applyThemeChoice(mode) {
  try {
    Appearance.setColorScheme?.(mode === "light" || mode === "dark" ? mode : "unspecified");
  } catch {
    // En la versión web no existe.
  }
}
