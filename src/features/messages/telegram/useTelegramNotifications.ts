import { isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MessagePreview } from "../messagePreview";
import {
  clearTelegramNotifications,
  getTelegramNotificationState,
  launchTelegram,
  listenTelegramNotificationsChanged,
  openTelegramNotificationSettings,
  requestTelegramNotificationAccess,
  setTelegramNotificationsEnabled,
  type TelegramSnapshot,
} from "./api";
import { isTelegramNotificationsEnabled, saveTelegramNotificationsEnabled } from "./storage";

const EMPTY_SNAPSHOT: TelegramSnapshot = {
  revision: 0,
  enabled: false,
  status: "disabled",
  items: [],
  error: null,
};
const PREVIEW_MS = 6000;

export function useTelegramNotifications(canPreview: boolean) {
  const [snapshot, setSnapshot] = useState(EMPTY_SNAPSHOT);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(isTauri);
  const [previewWindow, setPreviewWindow] = useState<{ id: string; receivedAt: number } | null>(null);
  const canPreviewRef = useRef(canPreview);
  const revisionRef = useRef(-1);
  const actionPending = useRef(false);
  const previewTimer = useRef<number | null>(null);

  useLayoutEffect(() => {
    canPreviewRef.current = canPreview;
    if (!canPreview) setPreviewWindow(null);
  }, [canPreview]);

  const acceptSnapshot = useCallback((next: TelegramSnapshot) => {
    if (next.revision < revisionRef.current) return false;
    revisionRef.current = next.revision;
    setSnapshot(next);
    return true;
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    void (async () => {
      unlisten = await listenTelegramNotificationsChanged(({ payload }) => {
        if (cancelled || !acceptSnapshot(payload.snapshot)) return;
        if (!payload.snapshot.enabled || !payload.newestId || !canPreviewRef.current) return;
        const item = payload.snapshot.items.find((entry) => entry.id === payload.newestId);
        if (!item) return;
        setPreviewWindow({ id: item.id, receivedAt: Date.now() });
      });
      if (cancelled) { unlisten?.(); return; }
      const current = await getTelegramNotificationState();
      if (cancelled) return;
      const wanted = isTelegramNotificationsEnabled();
      if (current.enabled !== wanted) {
        acceptSnapshot(await setTelegramNotificationsEnabled(wanted));
      } else {
        acceptSnapshot(current);
      }
    })().catch((error: unknown) => {
      if (!cancelled) setActionError(String(error));
    }).finally(() => {
      if (!cancelled) setBusy(false);
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [acceptSnapshot]);

  useEffect(() => {
    if (!previewWindow) return;
    const timer = window.setTimeout(() => setPreviewWindow(null), PREVIEW_MS);
    return () => window.clearTimeout(timer);
  }, [previewWindow]);

  useEffect(() => () => {
    if (previewTimer.current !== null) window.clearTimeout(previewTimer.current);
  }, []);

  const run = useCallback(async (action: () => Promise<void>) => {
    if (actionPending.current) return false;
    if (!isTauri()) {
      setActionError("Telegram 通知仅在桌面版可用。");
      return false;
    }
    actionPending.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await action();
      return true;
    } catch (error) {
      setActionError(String(error));
      return false;
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }, []);

  const setEnabled = useCallback((enabled: boolean) => run(async () => {
    acceptSnapshot(await setTelegramNotificationsEnabled(enabled));
    saveTelegramNotificationsEnabled(enabled);
    if (!enabled) setPreviewWindow(null);
  }), [acceptSnapshot, run]);

  const requestAccess = useCallback(() => run(async () => {
    await requestTelegramNotificationAccess();
    await new Promise((resolve) => window.setTimeout(resolve, 600));
    acceptSnapshot(await getTelegramNotificationState());
  }), [acceptSnapshot, run]);

  const openSettings = useCallback(() => run(async () => {
    await openTelegramNotificationSettings(
      snapshot.status === "permissionDenied" || snapshot.status === "permissionRequired",
    );
  }), [run, snapshot.status]);

  const refresh = useCallback(() => run(async () => {
    acceptSnapshot(await getTelegramNotificationState());
  }), [acceptSnapshot, run]);

  const clear = useCallback(() => run(async () => {
    acceptSnapshot(await clearTelegramNotifications());
    setPreviewWindow(null);
  }), [acceptSnapshot, run]);

  const openTelegram = useCallback(async (): Promise<boolean> => {
    const opened = await run(async () => {
      await launchTelegram();
      setPreviewWindow(null);
    });
    return opened;
  }, [run]);

  return {
    snapshot,
    busy,
    actionError,
    setEnabled,
    requestAccess,
    openSettings,
    refresh,
    clear,
    openTelegram,
    preview: canPreview && previewWindow
      ? (() => {
          const item = snapshot.items.find((entry) => entry.id === previewWindow.id);
          return item ? {
            source: "telegram" as const,
            title: item.title,
            body: item.body,
            receivedAt: previewWindow.receivedAt,
          } satisfies MessagePreview : null;
        })()
      : null,
  };
}

export type TelegramNotificationsController = ReturnType<typeof useTelegramNotifications>;
