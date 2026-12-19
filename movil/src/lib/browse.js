// Lo que se estaba viendo en Alabanzas (con su filtro o búsqueda), para pasar a la anterior
// o a la siguiente desde dentro de una alabanza, como en los listados.
import { createStore } from "./store";

export const browseStore = createStore({ label: "Todas las alabanzas", numbers: [] });

export function setBrowse(label, numbers) {
  browseStore.set({ label, numbers });
}
