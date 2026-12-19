import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import {
  Check,
  Clipboard,
  Copy,
  FileText,
  Folder,
  FolderOpen,
  ImageIcon,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { useTranslation } from "../../i18n";
import {
  clearFileShelf,
  copyFileShelfItems,
  getFileShelf,
  listenFileShelfChanged,
  openFileShelfItem,
  removeFileShelfItems,
  revealFileShelfItem,
  startFileShelfDrag,
  toggleFileShelfPin,
  type FileShelfItem,
  type FileShelfSnapshot,
} from "./api";
import "./FileShelfPanel.css";

function formatSize(size: number) {
  if (size >= 1024 * 1024 * 1024) return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${size} B`;
}

function isImageFile(name: string) {
  return /\.(png|jpe?g|gif|webp|bmp)$/i.test(name);
}

function ItemIcon({ item }: { item: FileShelfItem }) {
  if (item.isDir) return <Folder size={20} strokeWidth={1.8} />;
  if (isImageFile(item.name)) return <ImageIcon size={20} strokeWidth={1.8} />;
  return <FileText size={20} strokeWidth={1.8} />;
}

export function FileShelfPanel() {
  const t = useTranslation();
  const [snapshot, setSnapshot] = useState<FileShelfSnapshot>({ items: [] });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [error, setError] = useState("");
  const copiedTimer = useRef<number | null>(null);
  const clearTimer = useRef<number | null>(null);

  const refresh = useCallback(() => {
    void getFileShelf()
      .then(setSnapshot)
      .catch((failure) => setError(String(failure)));
  }, []);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    refresh();
    void listenFileShelfChanged(() => {
      if (!disposed) refresh();
    }).then((nextUnlisten) => {
      if (disposed) nextUnlisten();
      else unlisten = nextUnlisten;
    });
    return () => {
      disposed = true;
      unlisten?.();
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
      if (clearTimer.current !== null) window.clearTimeout(clearTimer.current);
    };
  }, [refresh]);

  const copyItem = async (item: FileShelfItem) => {
    try {
      await copyFileShelfItems([item.id]);
      setCopiedId(item.id);
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopiedId(null), 1100);
      setError("");
    } catch (failure) {
      setError(String(failure));
    }
  };

  const removeItem = async (item: FileShelfItem) => {
    try {
      setSnapshot(await removeFileShelfItems([item.id]));
      setError("");
    } catch (failure) {
      setError(String(failure));
    }
  };

  const startDrag = async (item: FileShelfItem, event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
    if (item.missing) return;
    setDraggingId(item.id);
    try {
      setSnapshot(await startFileShelfDrag([item.id], false));
      setError("");
    } catch (failure) {
      setError(String(failure));
    } finally {
      setDraggingId(null);
    }
  };

  const requestClear = () => {
    if (!confirmingClear) {
      setConfirmingClear(true);
      if (clearTimer.current !== null) window.clearTimeout(clearTimer.current);
      clearTimer.current = window.setTimeout(() => setConfirmingClear(false), 3000);
      return;
    }
    if (clearTimer.current !== null) window.clearTimeout(clearTimer.current);
    setConfirmingClear(false);
    void clearFileShelf()
      .then(setSnapshot)
      .catch((failure) => setError(String(failure)));
  };

  if (snapshot.items.length === 0) {
    return (
      <div className="file-shelf-panel file-shelf-panel--empty">
        <div className="file-shelf-empty__icons" aria-hidden="true">
          <FileText size={20} strokeWidth={1.8} />
          <Folder size={24} strokeWidth={1.8} />
          <FileText size={20} strokeWidth={1.8} />
        </div>
        <strong>{t.fileShelf.emptyTitle}</strong>
        <span>{t.fileShelf.emptyHint}</span>
        {error && (
          <span className="file-shelf-panel__error" role="alert">
            {error}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="file-shelf-panel">
      <div className="file-shelf-panel__header">
        <span>{t.fileShelf.title}</span>
        <strong>{snapshot.items.length}</strong>
        <button
          type="button"
          className="file-shelf-panel__clear"
          title={confirmingClear ? t.fileShelf.confirmClear : t.fileShelf.clear}
          aria-label={confirmingClear ? t.fileShelf.confirmClear : t.fileShelf.clear}
          onClick={requestClear}
        >
          {confirmingClear ? <Check size={14} /> : <Trash2 size={14} />}
        </button>
      </div>
      <div className="file-shelf-panel__list" role="list">
        {snapshot.items.map((item) => (
          <div
            key={item.id}
            className={`file-shelf-item${item.missing ? " file-shelf-item--missing" : ""}${
              draggingId === item.id ? " file-shelf-item--dragging" : ""
            }`}
            role="listitem"
            onPointerDown={(event) => void startDrag(item, event)}
            title={item.missing ? t.fileShelf.missing : item.path}
          >
            <span className="file-shelf-item__icon">
              <ItemIcon item={item} />
            </span>
            <span className="file-shelf-item__body">
              <span className="file-shelf-item__name">{item.name}</span>
              <span className="file-shelf-item__meta">
                {item.missing
                  ? t.fileShelf.missing
                  : item.isDir
                    ? t.fileShelf.title
                    : formatSize(item.size)}
              </span>
            </span>
            <div className="file-shelf-item__actions">
              <button
                type="button"
                title={copiedId === item.id ? t.fileShelf.copied : t.fileShelf.copy}
                aria-label={copiedId === item.id ? t.fileShelf.copied : t.fileShelf.copy}
                disabled={item.missing}
                onClick={() => void copyItem(item)}
              >
                {copiedId === item.id ? <Check size={13} /> : <Copy size={13} />}
              </button>
              <button
                type="button"
                title={t.fileShelf.open}
                aria-label={t.fileShelf.open}
                disabled={item.missing}
                onClick={() => void openFileShelfItem(item.id).catch((failure) => setError(String(failure)))}
              >
                <FolderOpen size={13} />
              </button>
              <button
                type="button"
                title={t.fileShelf.reveal}
                aria-label={t.fileShelf.reveal}
                disabled={item.missing}
                onClick={() => void revealFileShelfItem(item.id).catch((failure) => setError(String(failure)))}
              >
                <Clipboard size={13} />
              </button>
              <button
                type="button"
                title={item.pinned ? t.fileShelf.unpin : t.fileShelf.pin}
                aria-label={item.pinned ? t.fileShelf.unpin : t.fileShelf.pin}
                aria-pressed={item.pinned}
                onClick={() => void toggleFileShelfPin(item.id).then(setSnapshot).catch((failure) => setError(String(failure)))}
              >
                {item.pinned ? <PinOff size={13} /> : <Pin size={13} />}
              </button>
              <button
                type="button"
                title={t.fileShelf.remove}
                aria-label={t.fileShelf.remove}
                onClick={() => void removeItem(item)}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>
      {error && (
        <span className="file-shelf-panel__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
