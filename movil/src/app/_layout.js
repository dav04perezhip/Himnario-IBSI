import { useEffect, useState } from "react";
import { ActivityIndicator, AppState, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { applyThemeChoice, useTheme } from "../lib/theme";
import { loadSettings, settingsStore } from "../lib/settings";
import { loadLists } from "../lib/lists";
import { loadMine } from "../lib/mine";
import { connectAllGroups, loadGroups, reconnectGroupsIfNeeded, useGroups } from "../lib/groups";
import { enableBackgroundLists, markAllNoticed, NOTICES } from "../lib/background";
import { refreshShared, startCatalog } from "../lib/catalog";
import { loadAdmin } from "../lib/admin";
import { SheetHost } from "../components/Sheet";
import { ToastHost } from "../components/Toast";
import { LiveBar } from "../components/LiveBar";
import { RolePicker } from "../components/RolePicker";
import { NoticeLinks } from "../components/NoticeLinks";

export default function RootLayout() {
  const theme = useTheme();
  const [ready, setReady] = useState(false);
  const inGroup = useGroups().some((group) => group.me);

  useEffect(() => {
    (async () => {
      await loadSettings();
      applyThemeChoice(settingsStore.get().theme);
      await Promise.all([loadLists(), loadGroups(), loadAdmin(), loadMine()]);
      setReady(true);
      startCatalog();
      connectAllGroups();
    })();
    // Al volver a la app: reconectar los grupos y bajar alabanzas nuevas.
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        reconnectGroupsIfNeeded();
        refreshShared();
      } else if (state === "background") {
        markAllNoticed();
      }
    });
    return () => sub.remove();
  }, []);

  // Al estar en un grupo: recibir los listados con la app cerrada (y pedir permiso para avisar).
  useEffect(() => {
    if (ready && inGroup) enableBackgroundLists();
  }, [ready, inGroup]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.background }}>
        <ActivityIndicator color={theme.primaryText} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.primary },
          headerTintColor: theme.onPrimary,
          headerTitleStyle: { fontWeight: "700" },
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: theme.background }
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="alabanza/[number]" options={{ title: "" }} />
        <Stack.Screen name="en-vivo" options={{ title: "En vivo" }} />
        <Stack.Screen name="listado/[id]" options={{ title: "Listado" }} />
        <Stack.Screen name="grupo/[code]/index" options={{ title: "Grupo" }} />
        <Stack.Screen name="grupo/[code]/listado/[listId]" options={{ title: "Listado del grupo" }} />
        <Stack.Screen name="grupo/[code]/nuevo" options={{ title: "Nuevo listado" }} />
        <Stack.Screen name="elegir" options={{ title: "Agregar alabanzas", presentation: "modal" }} />
        <Stack.Screen name="editar" options={{ title: "Agregar alabanza" }} />
        <Stack.Screen name="l/[code]" options={{ title: "Listado compartido" }} />
        <Stack.Screen name="g/[code]" options={{ headerShown: false }} />
      </Stack>
      <LiveBar />
      <SheetHost />
      <ToastHost />
      <RolePicker />
      {NOTICES ? <NoticeLinks /> : null}
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
