import { readString, writeString } from "../../../lib/storage";

export const TELEGRAM_ENABLED_KEY = "focusd-island-telegram-notifications-enabled";

export function isTelegramNotificationsEnabled() {
  return readString(TELEGRAM_ENABLED_KEY) !== "false";
}

export function saveTelegramNotificationsEnabled(enabled: boolean) {
  writeString(TELEGRAM_ENABLED_KEY, String(enabled));
}
