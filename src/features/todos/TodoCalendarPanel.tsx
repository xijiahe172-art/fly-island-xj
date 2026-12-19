import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "../../i18n";
import { getLocalDateString } from "../../utils/date";
import type { TodoArchive, TodoItem } from "./types";
import { calendarMarkOn } from "./calendar-marks";
import { en as calendarMarksEn, zhCN as calendarMarksZh } from "../../i18n/sections/calendarMarks";
import "./TodoCalendarPanel.css";

type DayData = {
  todos: TodoItem[];
  dailyNote: string;
};

function monthDays(year: number, month: number) {
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const total = new Date(year, month, 0).getDate();
  const cells: Array<string | null> = [];
  for (let index = 0; index < firstWeekday; index += 1) cells.push(null);
  for (let day = 1; day <= total; day += 1) {
    cells.push(getLocalDateString(new Date(year, month - 1, day)));
  }
  return cells;
}

function parseMonth(date: string): [number, number] {
  const [year, month] = date.split("-").map(Number);
  return [year || new Date().getFullYear(), month || new Date().getMonth() + 1];
}

export function TodoCalendarPanel({
  today,
  todos,
  dailyNote,
  archives,
}: {
  today: string;
  todos: TodoItem[];
  dailyNote: string;
  archives: TodoArchive[];
}) {
  const t = useTranslation();
  const [viewMonth, setViewMonth] = useState(() => parseMonth(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const archiveByDate = useMemo(
    () => new Map(archives.map((archive) => [archive.date, archive])),
    [archives],
  );

  const dayData = (date: string): DayData => {
    if (date === today) {
      return { todos, dailyNote };
    }
    const archive = archiveByDate.get(date);
    return archive ? { todos: archive.todos, dailyNote: archive.dailyNote } : { todos: [], dailyNote: "" };
  };

  const [year, month] = viewMonth;
  const marksText = t.localeTag === "zh-CN" ? calendarMarksZh : calendarMarksEn;
  const cells = useMemo(() => monthDays(year, month), [year, month]);
  const selected = dayData(selectedDate);
  const selectedMark = calendarMarkOn(selectedDate, marksText);
  const completed = selected.todos.filter((todo) => todo.completed).length;
  const selectedDay = new Date(`${selectedDate}T00:00:00`);
  const dateLabel = Number.isNaN(selectedDay.getTime())
    ? selectedDate
    : new Intl.DateTimeFormat(t.localeTag, { year: "numeric", month: "long", day: "numeric" }).format(selectedDay);
  const weekdayLabel = Number.isNaN(selectedDay.getTime())
    ? ""
    : new Intl.DateTimeFormat(t.localeTag, { weekday: "long" }).format(selectedDay);

  const changeMonth = (offset: number) => {
    setViewMonth(([currentYear, currentMonth]) => {
      const date = new Date(currentYear, currentMonth - 1 + offset, 1);
      return [date.getFullYear(), date.getMonth() + 1];
    });
  };

  return (
    <div className="todo-calendar-panel">
      <section className="todo-calendar-panel__month">
        <header className="todo-calendar-panel__header">
          <h2>{t.calendar.monthLabel(year, month)}</h2>
          <div className="todo-calendar-panel__nav">
            <button
              type="button"
              title={t.calendar.today}
              onClick={() => {
                setViewMonth(parseMonth(today));
                setSelectedDate(today);
              }}
            >
              {t.calendar.today}
            </button>
            <button
              type="button"
              title={t.calendar.previousMonth}
              aria-label={t.calendar.previousMonth}
              onClick={() => changeMonth(-1)}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              title={t.calendar.nextMonth}
              aria-label={t.calendar.nextMonth}
              onClick={() => changeMonth(1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </header>
        <div className="todo-calendar-panel__weekdays">
          {t.calendar.weekdays.map((weekday) => (
            <span key={weekday}>{weekday}</span>
          ))}
        </div>
        <div className="todo-calendar-panel__grid">
          {cells.map((date, index) => {
            if (!date) {
              return <span key={`blank-${index}`} className="todo-calendar-panel__blank" />;
            }
            const data = dayData(date);
            const dotCount = Math.min(3, data.todos.length + (data.dailyNote.trim() ? 1 : 0));
            const isToday = date === today;
            const isSelected = date === selectedDate;
            const mark = calendarMarkOn(date, marksText);
            return (
              <button
                key={date}
                className={`todo-calendar-panel__day${isToday ? " todo-calendar-panel__day--today" : ""}${isSelected ? " todo-calendar-panel__day--selected" : ""}${mark.rest ? " todo-calendar-panel__day--rest" : ""}`}
                type="button"
                aria-label={mark.spoken ? `${date} · ${mark.spoken}` : date}
                title={mark.spoken || undefined}
                aria-pressed={isSelected}
                onClick={() => setSelectedDate(date)}
              >
                <span>{Number(date.slice(8))}</span>
                {mark.caption && (
                  <span className={`todo-calendar-panel__mark todo-calendar-panel__mark--${mark.tone}`} aria-hidden="true">
                    {mark.caption}
                  </span>
                )}
                <span className="todo-calendar-panel__dots" aria-hidden="true">
                  {Array.from({ length: dotCount }, (_, dotIndex) => (
                    <i key={dotIndex} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="todo-calendar-panel__detail">
        <header className="todo-calendar-panel__detail-head">
          <div>
            <h2>{selectedDate === today ? t.calendar.today : dateLabel}</h2>
            <p>
              {dateLabel} · {weekdayLabel}
            </p>
            {selectedMark.detail && (
              <p className="todo-calendar-panel__mark-detail">{selectedMark.detail}</p>
            )}
          </div>
          {selected.todos.length > 0 && (
            <span>{t.archive.summaryDone(completed, selected.todos.length)}</span>
          )}
        </header>
        <div className="todo-calendar-panel__todos">
          {selected.todos.length === 0 ? (
            <p className="todo-calendar-panel__empty">{t.archive.noTasks}</p>
          ) : (
            selected.todos
              .filter((todo) => todo.kind !== "update")
              .map((todo) => (
                <div
                  key={todo.id}
                  className={`todo-calendar-panel__todo${todo.completed ? " todo-calendar-panel__todo--done" : ""}`}
                >
                  <span className="todo-calendar-panel__check" aria-hidden="true">
                    {todo.completed && <Check size={12} strokeWidth={2.6} />}
                  </span>
                  <span>{todo.title}</span>
                </div>
              ))
          )}
        </div>
      </section>
    </div>
  );
}
