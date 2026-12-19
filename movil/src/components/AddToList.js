// "Agregar a un listado": los listados propios y los del grupo donde se puede agregar.
import { router } from "expo-router";
import { addToList, createList, listsStore } from "../lib/lists";
import { addToGroupList, groupsStore } from "../lib/groups";
import { isSinger } from "../lib/settings";
import { showToast } from "../lib/toast";
import { showSheet } from "./Sheet";

export function openAddToList(hymn) {
  const lists = listsStore.get();
  const singer = isSinger();
  const groupOptions = [];
  // "Mis alabanzas" solo van a listados propios: los demás del grupo no las tienen.
  if (!singer && !hymn.mine) {
    groupsStore.get().groups.forEach((group) => {
      group.lists.forEach((list) => {
        if (list.items.some((item) => item.n === hymn.number)) return;
        groupOptions.push({
          label: `👥 ${group.name} · ${list.name}`,
          onPress: () => {
            if (addToGroupList(group.code, list.id, hymn.number)) showToast(`Agregada a “${list.name}” del grupo.`);
          }
        });
      });
    });
  }
  showSheet({
    title: `Agregar “${hymn.title}”`,
    options: [
      {
        label: "＋ Nuevo listado",
        onPress: () => newListWith(hymn)
      },
      ...lists.map((list) => ({
        label: `${list.hymns.includes(hymn.number) ? "✓ " : ""}${list.name} (${list.hymns.length})`,
        onPress: () => {
          if (list.hymns.includes(hymn.number)) showToast("Ya está en ese listado.");
          else if (addToList(list.id, hymn.number)) showToast(`Agregada a “${list.name}”.`);
          else showToast("Ese listado ya está lleno.");
        }
      })),
      ...groupOptions
    ]
  });
}

export function newListWith(hymn) {
  setTimeout(() => {
    showSheet({
      title: "Nuevo listado",
      inputs: [{ key: "name", label: "Nombre", placeholder: "Ej.: Domingo en la mañana", maxLength: 60 }],
      confirmLabel: "Crear listado",
      onConfirm: ({ name }) => {
        const list = createList(name || "Listado", hymn ? [hymn.number] : []);
        showToast(hymn ? `Agregada a “${list.name}”.` : `Listado “${list.name}” creado.`);
        if (!hymn) router.push(`/listado/${list.id}`);
      }
    });
  }, 350);
}
