import { invoke } from "@tauri-apps/api/core";
import { listen, type EventCallback } from "@tauri-apps/api/event";

export type TelegramNotice = {
  id: string;
  title: string;
  body: string;
  createdAt: number;
};

export type TelegramSnapshot = {
  revision: number;
  enabled: boolean;
  status: "disabled" | "waiting" | "listening" | "permissionDenied" | "permissionRequired" | "error";
  items: TelegramNotice[];
  error: string | null;
};

export type TelegramEvent = {
  snapshot: TelegramSnapshot;
  newestId: string | null;
};

export const TELEGRAM_NOTIFICATIONS_CHANGED_EVENT = "telegram-notifications-changed";

export function getTelegramNotificationState() {
  return invoke<TelegramSnapshot>("get_telegram_notification_state");
}

export function setTelegramNotificationsEnabled(enabled: boolean) {
  return invoke<TelegramSnapshot>("set_telegram_notifications_enabled", { enabled });
}

export function clearTelegramNotifications() {
  return invoke<TelegramSnapshot>("clear_telegram_notifications");
}

export function launchTelegram() {
  return invoke("open_telegram");
}

// Windows notification access is global, so the existing permission command covers Telegram too.
export function requestTelegramNotificationAccess() {
  return invoke<string>("request_qq_notification_access");
}

export function openTelegramNotificationSettings(access: boolean) {
  return invoke("open_qq_notification_settings", { access });
}

export function listenTelegramNotificationsChanged(handler: EventCallback<TelegramEvent>) {
  return listen<TelegramEvent>(TELEGRAM_NOTIFICATIONS_CHANGED_EVENT, handler);
}
