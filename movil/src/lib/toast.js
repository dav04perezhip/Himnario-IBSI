// Avisos cortos abajo de la pantalla.
import { createStore } from "./store";

export const toastStore = createStore(null);
let timer = null;

export function showToast(text) {
  clearTimeout(timer);
  toastStore.set({ text, id: Date.now() });
  timer = setTimeout(() => toastStore.set(null), 3200);
}
