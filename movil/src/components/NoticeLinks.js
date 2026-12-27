// Al tocar el aviso de un listado nuevo, se abre ese listado.
import { useEffect } from "react";
import { router } from "expo-router";
import * as Notifications from "expo-notifications";

export function NoticeLinks() {
  const response = Notifications.useLastNotificationResponse();
  const url = response?.notification.request.content.data?.url;

  useEffect(() => {
    if (typeof url !== "string") return;
    Notifications.clearLastNotificationResponse();
    router.push(url);
  }, [url]);

  return null;
}
