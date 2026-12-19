import { useCallback, useEffect, useMemo, useState } from "react";
import { loadCurrentTodoDate, loadDailyNote, saveCurrentTodoDate, saveDailyNote } from "./storage";
import { withoutUpdateTodo } from "./updateTodo";
import type { ArchiveLayout, TodoItem, TodoPageMode } from "./types";
import { useTodoArchives } from "./useTodoArchives";
import { useTodoList } from "./useTodoList";
import { useTodoRollover } from "./useTodoRollover";
import { useTodoSaving } from "./useTodoSaving";

type TodosOptions = {
  carryOverIncompleteTodos: boolean;
  /** Called after a todo becomes the active one shown on the collapsed island. */
  onStartTodo: () => void;
  /** Called when a manual save has no directory to write to. */
  onMissingSaveDirectory: () => void;
};

/** The todo notebook: today's list and daily note, archives, markdown saving and the daily rollover. */
export function useTodos({
  carryOverIncompleteTodos,
  onStartTodo,
  onMissingSaveDirectory,
}: TodosOptions) {
  const list = useTodoList(onStartTodo);
  const { todos, setTodos, setDraftTodo, activeTodoId, setActiveTodoId } = list;
  const persistedTodos = useMemo(() => withoutUpdateTodo(todos), [todos]);
  const [dailyNote, setDailyNote] = useState(loadDailyNote);
  const [currentTodoDate, setCurrentTodoDate] =
    useState<string>(loadCurrentTodoDate);
  const { archives, upsertArchive } = useTodoArchives();
  const [todoPageMode, setTodoPageMode] = useState<TodoPageMode>("today");
  const [archiveLayout, setArchiveLayout] = useState<ArchiveLayout>("cards");
  const [selectedArchiveDate, setSelectedArchiveDate] = useState<string | null>(
    null,
  );
  const selectedArchive =
    archives.find((archive) => archive.date === selectedArchiveDate) ?? null;
  const { saveDirectory, saveState, saveTodosToDisk, saveTodayTodos } =
    useTodoSaving({
      currentTodoDate,
      todos: persistedTodos,
      dailyNote,
      upsertArchive,
      onMissingSaveDirectory,
    });

  // 当天的档案跟着走：勾完成/计时结算后，同一天的档案同步更新，
  // 否则回顾页会显示保存那一刻的旧状态。
  useEffect(() => {
    const todayArchive = archives.find(
      (archive) => archive.date === currentTodoDate,
    );
    if (!todayArchive) {
      return;
    }

    const sameLength = todayArchive.todos.length === persistedTodos.length;
    const unchanged =
      sameLength &&
      todayArchive.todos.every((stored, index) => {
        const live = persistedTodos[index];
        return (
          stored.id === live.id &&
          stored.title === live.title &&
          stored.completed === live.completed &&
          (stored.spentMs ?? 0) === (live.spentMs ?? 0)
        );
      });
    if (unchanged) {
      return;
    }

    upsertArchive(
      currentTodoDate,
      persistedTodos,
      dailyNote,
      todayArchive.savedToDisk,
      todayArchive.filePath,
    );
  }, [
    archives,
    currentTodoDate,
    dailyNote,
    persistedTodos,
    upsertArchive,
  ]);

  const showArchive = useCallback(() => {    setTodoPageMode("archive");
    setSelectedArchiveDate(null);
    setDraftTodo("");
  }, [setDraftTodo]);

  const showToday = useCallback(() => {
    setTodoPageMode("today");
    setSelectedArchiveDate(null);
    setDraftTodo("");
  }, [setDraftTodo]);

  const showDaily = useCallback(() => {
    setTodoPageMode("daily");
    setSelectedArchiveDate(null);
    setDraftTodo("");
  }, [setDraftTodo]);

  const selectArchive = useCallback(
    (date: string) => {
      if (date === currentTodoDate) {
        showToday();
        return;
      }

      setSelectedArchiveDate(date);
      setTodoPageMode("review");
      setDraftTodo("");
    },
    [currentTodoDate, setDraftTodo, showToday],
  );

  const startDay = useCallback(
    (nextDate: string, carriedTodos: TodoItem[]) => {
      setTodos(carriedTodos);
      setDailyNote("");
      setActiveTodoId(null);
      setCurrentTodoDate(nextDate);
      setTodoPageMode("today");
      setSelectedArchiveDate(null);
    },
    [setActiveTodoId, setTodos],
  );

  useTodoRollover({
    currentTodoDate,
    todos: persistedTodos,
    dailyNote,
    carryOverIncompleteTodos,
    saveDirectory,
    saveTodosToDisk,
    upsertArchive,
    onStartDay: startDay,
  });

  useEffect(() => {
    saveDailyNote(dailyNote);
  }, [dailyNote]);

  useEffect(() => {
    saveCurrentTodoDate(currentTodoDate);
  }, [currentTodoDate]);

  return {
    todos,
    activeTodoId,
    todoPageMode,
    notebookProps: {
      todos,
      dailyNote,
      draft: list.draftTodo,
      activeTodoId,
      currentDate: currentTodoDate,
      pageMode: todoPageMode,
      archives,
      archiveLayout,
      selectedArchive,
      saveState,
      onDraftChange: setDraftTodo,
      onAddTodo: list.addTodo,
      onToggleTodo: list.toggleTodo,
      onUpdateTodo: list.updateTodoTitle,
      onStartTodo: list.startTodo,
      onPinTodo: list.pinTodo,
      onDeleteTodo: list.deleteTodo,
      onReorderTodo: list.reorderTodo,
      onSaveToday: saveTodayTodos,
      onShowArchive: showArchive,
      onShowDaily: showDaily,
      onShowToday: showToday,
      onDailyNoteChange: setDailyNote,
      onArchiveLayoutChange: setArchiveLayout,
      onSelectArchive: selectArchive,
    },
  };
}
