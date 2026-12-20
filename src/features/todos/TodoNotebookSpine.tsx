import { Archive, CalendarDays, Check, Save } from "lucide-react";
import { useTranslation } from "../../i18n";
import type { SaveState, TodoPageMode } from "./types";
import "./TodoNotebookSpine.css";

export function TodoNotebookSpine({
  pageMode,
  saveState,
  onShowToday,
  onSaveToday,
  onShowArchive,
}: {
  pageMode: TodoPageMode;
  saveState: SaveState;
  onShowToday: () => void;
  onSaveToday: () => void;
  onShowArchive: () => void;
}) {
  const t = useTranslation();
  const isTodayMode = pageMode === "today";
  const isDailyMode = pageMode === "daily";

  return (
    <div className="todo-notebook__spine">
      <button
        className={[
          "todo-spine-button",
          "todo-spine-button--today",
          isTodayMode || isDailyMode ? "todo-spine-button--active" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        type="button"
        title={t.notebook.backToToday}
        aria-label={t.notebook.backToToday}
        onClick={onShowToday}
      >
        <CalendarDays size={11} strokeWidth={2} aria-hidden="true" />
      </button>
      <button
        className={[
          "todo-spine-button",
          "todo-spine-button--save",
          saveState === "saved" ? "todo-spine-button--saved" : "",
          saveState === "saving" ? "todo-spine-button--saving" : "",
          saveState === "needs-path" || saveState === "error"
            ? "todo-spine-button--attention"
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
        type="button"
        title={t.notebook.saveToday}
        aria-label={t.notebook.saveTodayMarkdown}
        onClick={onSaveToday}
      >
        {saveState === "saved"
          ? <Check className="save-check-icon" size={12} strokeWidth={3} aria-hidden="true" />
          : <Save size={11} strokeWidth={2} aria-hidden="true" />}
      </button>
      <button
        className={[
          "todo-spine-button",
          "todo-spine-button--archive",
          pageMode === "archive" || pageMode === "review"
            ? "todo-spine-button--active"
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
        type="button"
        title={t.notebook.reviewSaved}
        aria-label={t.notebook.reviewSaved}
        onClick={onShowArchive}
      >
        <Archive size={11} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}
