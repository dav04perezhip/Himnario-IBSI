import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "../lib/store";
import { toastStore } from "../lib/toast";

export function ToastHost() {
  const toast = useStore(toastStore);
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: insets.bottom + 70 }]}>
      <View style={styles.toast}>
        <Text style={styles.text}>{toast.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  toast: { backgroundColor: "rgba(20,30,29,0.94)", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, maxWidth: 480 },
  text: { color: "#fff", fontSize: 15, textAlign: "center" }
});
