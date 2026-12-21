import { useMemo, useState } from "react";
import { AlarmClock, BellOff, CircleCheck, Repeat2, Trash2 } from "lucide-react";
import { useTranslation } from "../../i18n";
import {
  localDateOf,
  reminderClock,
  reminderCountdown,
} from "./reminders.ts";
import type { Reminder, ReminderRepeat } from "./reminders.ts";
import type { RemindersController } from "./useReminders.ts";
import "./RemindersPanel.css";

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function defaultDraft() {
  const date = new Date(Date.now() + 10 * 60_000);
  return {
    date: localDateOf(date.getTime()),
    time: `${pad2(date.getHours())}:${pad2(date.getMinutes())}`,
  };
}

function formatWhen(reminder: Reminder, localeTag: string, dailyLabel: string) {
  if (reminder.repeat === "daily") return dailyLabel;
  try {
    return new Intl.DateTimeFormat(localeTag, { month: "2-digit", day: "2-digit" }).format(new Date(reminder.nextAt));
  } catch {
    return localDateOf(reminder.nextAt);
  }
}

export function RemindersPanel({ controller }: { controller: RemindersController }) {
  const t = useTranslation();
  const copy = t.reminders;
  const { reminders, alert, now, addReminder, toggleReminder, removeReminder, acknowledgeAlert, snoozeAlert } = controller;
  const initial = defaultDraft();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [repeat, setRepeat] = useState<ReminderRepeat>("once");
  const [error, setError] = useState("");

  const sorted = useMemo(() => [...reminders].sort((left, right) => {
    if (left.enabled !== right.enabled) return left.enabled ? -1 : 1;
    return left.nextAt - right.nextAt || left.createdAt - right.createdAt;
  }), [reminders]);

  const submit = () => {
    const [hour, minute] = time.split(":").map(Number);
    if (!title.trim()) {
      setError(copy.errorTitle);
      return;
    }
    if (!Number.isInteger(hour) || !Number.isInteger(minute) || !addReminder({ title, hour, minute, repeat, date })) {
      setError(copy.errorPast);
      return;
    }
    setError("");
    setTitle("");
  };

  if (alert) {
    return (
      <div className="reminders-panel reminders-panel--alert">
        <section className="reminder-alert" role="alertdialog" aria-modal="false" aria-label={copy.alertTitle}>
          <div className="reminder-alert__halo" aria-hidden="true">
            <AlarmClock size={30} strokeWidth={1.7} />
          </div>
          <span className="reminder-alert__eyebrow">{copy.alertTitle}</span>
          <h2>{alert.title}</h2>
          <p>{copy.autoHint}</p>
          <div className="reminder-alert__actions">
            <button type="button" className="reminder-alert__dismiss" onClick={acknowledgeAlert}>
              <CircleCheck size={16} strokeWidth={2} aria-hidden="true" /> {copy.dismiss}
            </button>
            <button type="button" className="reminder-alert__snooze" onClick={snoozeAlert}>
              {copy.snooze}
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="reminders-panel">
      <header className="reminders-panel__head">
        <div>
          <h2>{copy.title}</h2>
          <p>{copy.autoHint}</p>
        </div>
      </header>
      <form className="reminder-form" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <input
          className="reminder-form__title"
          value={title}
          maxLength={80}
          placeholder={copy.eventPlaceholder}
          aria-label={copy.eventPlaceholder}
          onChange={(event) => { setTitle(event.target.value); setError(""); }}
        />
        <div className="reminder-form__row">
          {repeat === "once" && (
            <label className="reminder-form__field reminder-form__field--date">
              <span>{copy.date}</span>
              <input type="date" value={date} min={localDateOf(Date.now())} onChange={(event) => { setDate(event.target.value); setError(""); }} />
            </label>
          )}
          <label className="reminder-form__field">
            <span>{copy.time}</span>
            <input type="time" value={time} onChange={(event) => { setTime(event.target.value); setError(""); }} />
          </label>
          <label className="reminder-form__field">
            <span>{copy.repeat}</span>
            <select value={repeat} onChange={(event) => { setRepeat(event.target.value as ReminderRepeat); setError(""); }}>
              <option value="once">{copy.once}</option>
              <option value="daily">{copy.daily}</option>
            </select>
          </label>
          <button type="submit" className="reminder-form__add"><AlarmClock size={14} strokeWidth={2} aria-hidden="true" /> {copy.add}</button>
        </div>
        {error && <p className="reminders-panel__error" role="alert">{error}</p>}
      </form>

      <div className="reminders-panel__list" role="list" aria-label={copy.title}>
        {sorted.length === 0 ? (
          <div className="reminders-panel__empty">
            <BellOff size={24} strokeWidth={1.6} aria-hidden="true" />
            <span>{copy.empty}</span>
          </div>
        ) : sorted.map((reminder) => {
          const remaining = reminder.nextAt - now;
          const status = !reminder.enabled
            ? copy.disabled
            : remaining > 0
              ? `${reminderCountdown(remaining)} ${copy.countdown}`
              : reminder.title;
          return (
            <article key={reminder.id} className={`reminder-row${reminder.enabled ? "" : " reminder-row--off"}`} role="listitem">
              <div className="reminder-row__clock">
                <strong>{reminderClock(reminder.hour, reminder.minute)}</strong>
                <span>
                  {reminder.repeat === "daily" && <Repeat2 size={10} strokeWidth={2} aria-hidden="true" />}
                  {formatWhen(reminder, t.localeTag, copy.everyDay)}
                </span>
              </div>
              <div className="reminder-row__main">
                <strong>{reminder.title}</strong>
                <span>{status}</span>
              </div>
              <button
                type="button"
                className={`reminder-row__toggle${reminder.enabled ? " reminder-row__toggle--on" : ""}`}
                role="switch"
                aria-checked={reminder.enabled}
                aria-label={(reminder.enabled ? copy.disableNamed : copy.enableNamed)(reminder.title)}
                title={(reminder.enabled ? copy.disableNamed : copy.enableNamed)(reminder.title)}
                onClick={() => toggleReminder(reminder.id)}
              >
                <i aria-hidden="true" />
              </button>
              <button
                type="button"
                className="reminder-row__delete"
                title={copy.deleteNamed(reminder.title)}
                aria-label={copy.deleteNamed(reminder.title)}
                onClick={() => removeReminder(reminder.id)}
              >
                <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
