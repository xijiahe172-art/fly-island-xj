import type { TodoItem } from "../../features/todos/types";
import { clamp } from "../../utils/number.ts";
import { getCollapsedTextUnits, getTodoTitleLineCount } from "../../utils/text.ts";

export const MIN_COLLAPSED_ISLAND_WIDTH = 195;
export const MAX_COLLAPSED_ISLAND_WIDTH = 235;
export const MIN_MESSAGE_COLLAPSED_ISLAND_WIDTH = 280;
export const MAX_MESSAGE_COLLAPSED_ISLAND_WIDTH = 340;
/** Audio-only collapsed capsule: pulse + compact wave, no text. */
export const COMPACT_AUDIO_COLLAPSED_ISLAND_WIDTH = 148;
export const MIN_COLLAPSED_TEXT_UNITS = 2;
export const MAX_COLLAPSED_TEXT_UNITS = 12;
export const BASE_EXPANDED_ISLAND_HEIGHT = 306;
export const TODO_ARCHIVE_EXPANDED_ISLAND_HEIGHT = 352;
export const MUSIC_EXPANDED_ISLAND_HEIGHT = 320;
export const MUSIC_SETTINGS_EXPANDED_ISLAND_HEIGHT = 460;
export const CLIPBOARD_EXPANDED_ISLAND_HEIGHT = 430;
export const TRANSLATION_EXPANDED_ISLAND_HEIGHT = 360;
export const CALENDAR_EXPANDED_ISLAND_HEIGHT = 380;
export const FILE_SHELF_EXPANDED_ISLAND_HEIGHT = 360;
export const AGENT_EXPANDED_ISLAND_HEIGHT = 430;
export const BATTERY_EXPANDED_ISLAND_HEIGHT = 290;
export const REMINDERS_EXPANDED_ISLAND_HEIGHT = 440;
export const REMINDER_COLLAPSED_ISLAND_WIDTH = 272;
export const TODO_ROW_HEIGHT = 46;
export const TODO_GROW_START_ROWS = 2;
export function getCollapsedIslandWidth(
  text: string,
  minWidth = MIN_COLLAPSED_ISLAND_WIDTH,
  maxWidth = MAX_COLLAPSED_ISLAND_WIDTH,
) {
  const visualUnits = getCollapsedTextUnits(text);
  const widthProgress =
    (clamp(
      visualUnits,
      MIN_COLLAPSED_TEXT_UNITS,
      MAX_COLLAPSED_TEXT_UNITS,
    ) -
      MIN_COLLAPSED_TEXT_UNITS) /
    (MAX_COLLAPSED_TEXT_UNITS - MIN_COLLAPSED_TEXT_UNITS);

  return Math.round(
    minWidth +
      widthProgress *
        (maxWidth - minWidth),
  );
}

export function getTodoVisualRows(todoList: TodoItem[]) {
  return todoList.reduce(
    (total, todo) => total + getTodoTitleLineCount(todo.title),
    0,
  );
}
