// Enlace de invitación a un grupo (https://…/g/CODIGO): abre el grupo o pide el nombre para unirse.
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { getGroup } from "../../lib/groups";
import { useTheme } from "../../lib/theme";

export default function GroupInviteLink() {
  const t = useTheme();
  const { code } = useLocalSearchParams();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const clean = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    if (getGroup(clean)) {
      router.replace(`/grupo/${clean}`);
      return;
    }
    router.replace({ pathname: "/grupos", params: { unirme: clean } });
  }, [code]);

  return <View style={{ flex: 1, backgroundColor: t.background }} />;
}
