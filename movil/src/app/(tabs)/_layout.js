import { View } from "react-native";
import { router, Tabs, usePathname } from "expo-router";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../lib/theme";
import { newListsOf, useGroups, useSeenLists } from "../../lib/groups";

function tabIcon(name) {
  function TabIcon({ color, size }) {
    return <Ionicons name={name} color={color} size={size} />;
  }
  return TabIcon;
}
const ICONS = {
  index: tabIcon("home"),
  alabanzas: tabIcon("musical-notes"),
  listados: tabIcon("list"),
  grupos: tabIcon("people"),
  ajustes: tabIcon("settings-sharp")
};

// Desde cualquier otra pestaña: deslizar desde el borde izquierdo regresa a Inicio,
// como el gesto de "atrás" del teléfono.
function EdgeBack() {
  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetX: 12,
    failOffsetY: [-25, 25],
    onDeactivate: (event) => {
      if (event.translationX > 60 || event.velocityX > 600) router.navigate("/");
    }
  });
  return (
    <GestureDetector gesture={pan}>
      <View style={{ position: "absolute", left: 0, top: 0, bottom: 90, width: 28 }} />
    </GestureDetector>
  );
}

export default function TabsLayout() {
  const pathname = usePathname();
  const theme = useTheme();
  const groups = useGroups();
  const seen = useSeenLists();
  const fresh = groups.reduce((sum, group) => sum + newListsOf(group, seen).length, 0);
  return (
    <View style={{ flex: 1 }}>
    <Tabs
      backBehavior="firstRoute"
      screenOptions={{
        headerStyle: { backgroundColor: theme.primary },
        headerTintColor: theme.onPrimary,
        headerTitleStyle: { fontWeight: "700" },
        tabBarActiveTintColor: theme.dark ? theme.accent : theme.primary,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.border },
        sceneStyle: { backgroundColor: theme.background }
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Inicio", headerTitle: "Himnario IBSI", tabBarIcon: ICONS.index }} />
      <Tabs.Screen name="alabanzas" options={{ title: "Alabanzas", tabBarIcon: ICONS.alabanzas }} />
      <Tabs.Screen name="listados" options={{ title: "Listados", tabBarIcon: ICONS.listados }} />
      <Tabs.Screen
        name="grupos"
        options={{ title: "Grupos", tabBarIcon: ICONS.grupos, tabBarBadge: fresh || undefined, tabBarBadgeStyle: { backgroundColor: theme.accent, color: "#1b1b1b" } }}
      />
      <Tabs.Screen name="ajustes" options={{ title: "Ajustes", tabBarIcon: ICONS.ajustes }} />
    </Tabs>
    {pathname !== "/" ? <EdgeBack /> : null}
    </View>
  );
}
