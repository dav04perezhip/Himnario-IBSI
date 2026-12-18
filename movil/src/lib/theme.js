// Colores de la versión web (styles.css), en claro y oscuro según el teléfono.
import { useColorScheme } from "react-native";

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

export function useTheme() {
  return useColorScheme() === "dark" ? dark : light;
}
