import { useCallback, useEffect, useMemo, useState } from "react";
import {
  loadReminders,
  makeReminder,
  nextDailyOccurrence,
  nextUpcomingReminder,
  REMINDER_ALERT_VISIBLE_MS,
  REMINDER_SNOOZE_MS,
  saveReminders,
  type ActiveReminderAlert,
  type Reminder,
  type ReminderDraft,
} from "./reminders.ts";
import { dateTimeValue } from "./reminders.ts";

function useReminderTone(alert: ActiveReminderAlert | null) {
  const startedAt = alert?.sound ? alert.startedAt : 0;

  useEffect(() => {
    if (!startedAt) return;
    let context: AudioContext | null = null;
    let interval = 0;
    let stopTimer = 0;
    let finished = false;

    const beep = () => {
      if (!context || finished) return;
      try {
        const now = context.currentTime;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(880, now);
        oscillator.frequency.setValueAtTime(660, now + 0.18);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.47);
      } catch {
        // Sound is best-effort; the visible card still works when audio output is unavailable.
      }
    };

    try {
      const AudioConstructor = window.AudioContext
        ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioConstructor) {
        context = new AudioConstructor();
        void context.resume();
        beep();
        interval = window.setInterval(beep, 1200);
        stopTimer = window.setTimeout(() => {
          finished = true;
          window.clearInterval(interval);
          if (context && context.state !== "closed") void context.close();
        }, REMINDER_ALERT_VISIBLE_MS);
      }
    } catch {
      // Keep the island usable without sound.
    }

    return () => {
      finished = true;
      window.clearInterval(interval);
      window.clearTimeout(stopTimer);
      if (context && context.state !== "closed") void context.close();
    };
  }, [startedAt]);
}

export function useReminders() {
  const [reminders, setReminders] = useState<Reminder[]>(() => loadReminders());
  const [alert, setAlert] = useState<ActiveReminderAlert | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    saveReminders(reminders);
  }, [reminders]);

  useEffect(() => {
    if (alert) {
      if (now - alert.startedAt >= REMINDER_ALERT_VISIBLE_MS) {
        const snoozeAt = Date.now() + REMINDER_SNOOZE_MS;
        setReminders((current) => current.map((reminder) => reminder.id === alert.reminderId
          ? { ...reminder, nextAt: snoozeAt, soundPending: false }
          : reminder));
        setAlert(null);
      }
      return;
    }
    const due = reminders
      .filter((reminder) => reminder.enabled && reminder.nextAt <= now)
      .sort((left, right) => left.nextAt - right.nextAt || left.createdAt - right.createdAt)[0];
    if (!due) return;
    setAlert({ reminderId: due.id, title: due.title, startedAt: now, sound: due.soundPending !== false });
    setReminders((current) => current.map((reminder) => reminder.id === due.id
      ? { ...reminder, soundPending: false }
      : reminder));
  }, [alert, now, reminders]);

  useReminderTone(alert);

  const addReminder = useCallback((draft: ReminderDraft) => {
    const created = makeReminder(draft);
    if (!created) return false;
    setReminders((current) => [...current, created]);
    setNow(Date.now());
    return true;
  }, []);

  const toggleReminder = useCallback((id: string) => {
    const currentTime = Date.now();
    setReminders((current) => current.map((reminder) => {
      if (reminder.id !== id) return reminder;
      if (reminder.enabled) return { ...reminder, enabled: false };
      let nextAt = reminder.repeat === "daily"
        ? nextDailyOccurrence(reminder.hour, reminder.minute, currentTime)
        : reminder.nextAt > currentTime
          ? reminder.nextAt
          : dateTimeValue(reminder.date, reminder.hour, reminder.minute);
      if (!Number.isFinite(nextAt) || nextAt <= currentTime) {
        const today = new Date(currentTime);
        const nextDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
        nextAt = dateTimeValue(
          `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}-${String(nextDate.getDate()).padStart(2, "0")}`,
          reminder.hour,
          reminder.minute,
        );
      }
      return { ...reminder, enabled: true, nextAt, soundPending: true };
    }));
    setNow(currentTime);
  }, []);

  const removeReminder = useCallback((id: string) => {
    setReminders((current) => current.filter((reminder) => reminder.id !== id));
    setAlert((current) => current?.reminderId === id ? null : current);
  }, []);

  const acknowledgeAlert = useCallback(() => {
    if (!alert) return;
    setReminders((current) => current.flatMap((reminder) => {
      if (reminder.id !== alert.reminderId) return [reminder];
      if (reminder.repeat === "daily") {
        return [{
          ...reminder,
          enabled: true,
          nextAt: nextDailyOccurrence(reminder.hour, reminder.minute, Date.now()),
          soundPending: true,
        }];
      }
      return [];
    }));
    setAlert(null);
  }, [alert]);

  const snoozeAlert = useCallback(() => {
    if (!alert) return;
    const snoozeAt = Date.now() + REMINDER_SNOOZE_MS;
    setReminders((current) => current.map((reminder) => reminder.id === alert.reminderId
      ? { ...reminder, nextAt: snoozeAt, soundPending: false }
      : reminder));
    setAlert(null);
  }, [alert]);

  const nextReminder = useMemo(() => nextUpcomingReminder(reminders, now), [now, reminders]);

  return {
    reminders,
    alert,
    now,
    nextReminder,
    addReminder,
    toggleReminder,
    removeReminder,
    acknowledgeAlert,
    snoozeAlert,
  };
}

export type RemindersController = ReturnType<typeof useReminders>;
