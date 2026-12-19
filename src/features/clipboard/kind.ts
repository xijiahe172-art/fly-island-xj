import type { ClipboardHistoryItem } from "./api";

/** What a history row holds, for the type filter; image captures may also retain `files`. */
export type ClipboardItemKind = "text" | "image" | "file";
export type ClipboardKindFilter = ClipboardItemKind | "any";

export function clipboardItemKind(item: Pick<ClipboardHistoryItem, "kind" | "files">): ClipboardItemKind {
  if (item.kind === "image") return "image";
  return item.files !== undefined && item.files.length > 0 ? "file" : "text";
}

export function matchesKind(item: Pick<ClipboardHistoryItem, "kind" | "files">, filter: ClipboardKindFilter) {
  return filter === "any" || clipboardItemKind(item) === filter;
}
