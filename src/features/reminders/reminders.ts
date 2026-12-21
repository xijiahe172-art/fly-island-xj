import { readJson, writeJson } from "../../lib/storage.ts";

export type ReminderRepeat = "once" | "daily";

export type Reminder = {
  id: string;
  title: string;
  hour: number;
  minute: number;
  repeat: ReminderRepeat;
  /** Local calendar date (YYYY-MM-DD) for a once reminder. */
  date?: string;
  enabled: boolean;
  /** Next normal occurrence, or the next snooze occurrence while a reminder is waiting. */
  nextAt: number;
  /** True only for the first normal occurrence of a reminder; snoozes stay silent. */
  soundPending: boolean;
  createdAt: number;
};

export type ReminderDraft = {
  title: string;
  hour: number;
  minute: number;
  repeat: ReminderRepeat;
  date?: string;
};

export type ActiveReminderAlert = {
  reminderId: string;
  title: string;
  startedAt: number;
  sound: boolean;
};

export const REMINDERS_STORAGE_KEY = "focusd-island-reminders";
export const REMINDER_ALERT_VISIBLE_MS = 60_000;
export const REMINDER_SNOOZE_MS = 5 * 60_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

export function localDateOf(timestamp: number) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function dateTimeValue(date: string | undefined, hour: number, minute: number) {
  if (!date || !DATE_PATTERN.test(date)) return NaN;
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

export function nextDailyOccurrence(hour: number, minute: number, after = Date.now()) {
  const date = new Date(after);
  date.setHours(hour, minute, 0, 0);
  if (date.getTime() <= after) date.setDate(date.getDate() + 1);
  return date.getTime();
}

export function reminderClock(hour: number, minute: number) {
  return `${pad2(hour)}:${pad2(minute)}`;
}

export function reminderCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours >= 10) return hours >= 10000 ? `${hours}:${minutes}` : `${hours}:${pad2(minutes)}`;
  if (hours > 0) return `${hours}:${minutes}:${seconds}`;
  if (minutes < 10) return `0:${minutes}:${pad2(seconds)}`;
  return `${minutes}:${pad2(seconds)}`;
}

export function reminderDateTimeLabel(reminder: Reminder, localeTag: string) {
  const date = new Date(reminder.nextAt);
  try {
    return new Intl.DateTimeFormat(localeTag, {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return `${localDateOf(reminder.nextAt)} ${reminderClock(reminder.hour, reminder.minute)}`;
  }
}

function sanitizeTitle(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 80) : "";
}

function normalizeReminder(value: unknown): Reminder | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const id = typeof raw.id === "string" ? raw.id.trim().slice(0, 100) : "";
  const title = sanitizeTitle(raw.title);
  const hour = typeof raw.hour === "number" && Number.isInteger(raw.hour) ? raw.hour : -1;
  const minute = typeof raw.minute === "number" && Number.isInteger(raw.minute) ? raw.minute : -1;
  const repeat = raw.repeat === "daily" ? "daily" : raw.repeat === "once" ? "once" : null;
  const nextAt = typeof raw.nextAt === "number" && Number.isFinite(raw.nextAt) ? raw.nextAt : NaN;
  if (!id || !title || hour < 0 || hour > 23 || minute < 0 || minute > 59 || !repeat || !Number.isFinite(nextAt)) return null;
  const date = typeof raw.date === "string" && DATE_PATTERN.test(raw.date)
    ? raw.date
    : repeat === "once" ? localDateOf(nextAt) : undefined;
  return {
    id,
    title,
    hour,
    minute,
    repeat,
    ...(date ? { date } : {}),
    enabled: raw.enabled !== false,
    nextAt,
    soundPending: raw.soundPending !== false,
    createdAt: typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

export function normalizeReminders(value: unknown): Reminder[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: Reminder[] = [];
  for (const entry of value) {
    const reminder = normalizeReminder(entry);
    if (!reminder || seen.has(reminder.id)) continue;
    seen.add(reminder.id);
    result.push(reminder);
  }
  return result;
}

export function loadReminders() {
  return normalizeReminders(readJson(REMINDERS_STORAGE_KEY));
}

export function saveReminders(reminders: readonly Reminder[]) {
  return writeJson(REMINDERS_STORAGE_KEY, reminders);
}

export function makeReminder(draft: ReminderDraft, now = Date.now()): Reminder | null {
  const title = sanitizeTitle(draft.title);
  if (!title || draft.hour < 0 || draft.hour > 23 || draft.minute < 0 || draft.minute > 59) return null;
  const nextAt = draft.repeat === "daily"
    ? nextDailyOccurrence(draft.hour, draft.minute, now)
    : dateTimeValue(draft.date, draft.hour, draft.minute);
  if (!Number.isFinite(nextAt) || nextAt <= now) return null;
  return {
    id: `reminder-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    hour: draft.hour,
    minute: draft.minute,
    repeat: draft.repeat,
    ...(draft.repeat === "once" && draft.date ? { date: draft.date } : {}),
    enabled: true,
    nextAt,
    soundPending: true,
    createdAt: now,
  };
}

export function nextUpcomingReminder(reminders: readonly Reminder[], now = Date.now()) {
  return reminders
    .filter((reminder) => reminder.enabled && reminder.nextAt > now)
    .sort((left, right) => left.nextAt - right.nextAt || left.createdAt - right.createdAt)[0] ?? null;
}
