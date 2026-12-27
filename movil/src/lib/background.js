// Recibir los listados del grupo con la app cerrada: cada cierto tiempo el teléfono despierta un momento
// a la app, que baja los listados, los guarda (quedan para verlos sin internet) y avisa si hay uno nuevo.
//
// El teléfono decide cuándo: 15 minutos es lo mínimo y suele tardar más. En iPhone deja de hacerlo si
// la persona cierra la app deslizándola. No funciona en Expo Go: hace falta la app compilada.
import { AppState, Platform } from "react-native";
import { isRunningInExpoGo } from "expo";
import * as BackgroundTask from "expo-background-task";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { allNewLists, groupsStore, listAuthor, syncListsInBackground } from "./groups";
import { readSecret } from "./settings";
import { readJson, writeJson } from "./store";

const TASK = "ibsi-listados-del-grupo";
const CHANNEL = "listados";
export const NOTICES = Platform.OS !== "web" && !isRunningInExpoGo();

// Listados que ya se avisaron (o que la persona ya tuvo a la vista en Inicio), para no repetir el aviso.
const NOTICED_KEY = "ibsi-app-noticed-lists-v1";
let noticed = null;

async function loadNoticed() {
  const saved = await readJson(NOTICED_KEY, []);
  noticed = noticed || new Set(Array.isArray(saved) ? saved : []);
}

// Al salir de la app: lo que ya está en Inicio no se avisa otra vez.
export function markAllNoticed() {
  noticed = new Set(allNewLists().map(({ list }) => list.id));
  return writeJson(NOTICED_KEY, [...noticed]);
}

async function notifyNewLists() {
  if (!noticed) await loadNoticed();
  const pending = allNewLists().filter(({ list }) => !noticed.has(list.id));
  if (!pending.length) return;
  pending.forEach(({ list }) => noticed.add(list.id));
  await writeJson(NOTICED_KEY, [...noticed]);
  for (const { group, list } of pending) {
    // Sin permiso para avisar no pasa nada: el listado ya quedó guardado.
    await Notifications.scheduleNotificationAsync({
      content: {
        title: list.name,
        body: [listAuthor(list), group.name].filter(Boolean).join(" · "),
        data: { url: `/grupo/${group.code}/listado/${list.id}` }
      },
      trigger: Platform.OS === "android" ? { channelId: CHANNEL } : null
    }).catch(() => {});
  }
}

export async function receiveLists() {
  if (AppState.currentState === "active") return; // con la app abierta llegan por la conexión del grupo
  const secret = await readSecret();
  if (!secret) return;
  await syncListsInBackground(secret);
  await notifyNewLists();
}

if (NOTICES) {
  TaskManager.defineTask(TASK, async () => {
    try {
      await receiveLists();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
  // Mientras el teléfono no la duerma, la app sigue conectada aunque no esté a la vista: se avisa al momento.
  groupsStore.subscribe(() => {
    if (AppState.currentState === "background") notifyNewLists();
  });
}

export async function enableBackgroundLists() {
  if (!NOTICES) return;
  try {
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: "Listados del grupo",
        // eslint-disable-next-line import/namespace -- sí existe; el linter no la encuentra en el paquete
        importance: Notifications.AndroidImportance.DEFAULT
      });
    }
    // El teléfono solo pregunta la primera vez.
    await Notifications.requestPermissionsAsync();
  } catch {
    // Sin esto la app sigue igual: los listados llegan al abrirla.
  }
}
