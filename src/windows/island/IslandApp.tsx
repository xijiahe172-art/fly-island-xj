import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useQQNotifications } from "../../features/messages/qq-notifications/QQNotifications";
import { useTelegramNotifications } from "../../features/messages/telegram/useTelegramNotifications";
import { useWeChatReminders } from "../../features/messages/wechat/WeChatReminders";
import { useQQMail } from "../../features/messages/qq-mail/QQMail";
import { MessagesPanel, type MessageView } from "../../features/messages/Messages";
import type { MessageSource } from "../../features/messages/messagePreview";
import { useIdleTuck } from "./useIslandAutomation";
import { useTranslation } from "../../i18n";
import { TodoNotebook } from "../../features/todos/TodoNotebook";
import { openSettingsWindow } from "../settings/api";
import { listenIslandOpenMessages, listenIslandOpenTranslation } from "./api";
import { TranslationPanel } from "../../features/translation/TranslationPanel";
import { TodoCalendarPanel } from "../../features/todos/TodoCalendarPanel";
import { FileShelfPanel } from "../../features/file-shelf/FileShelfPanel";
import { AgentPanel } from "../../features/agent-status/AgentPanel";
import { listenApprovalRequested } from "../../features/agent-status/approvals/api";
import { QuickLinksIslandPanel } from "../../features/quick-links/QuickLinksIslandPanel";
import { BatteryPanel } from "../../features/battery/BatteryPanel";
import { getQuickLinksIslandHeight } from "../../features/quick-links/islandHeight";
import {
  useQuickLinkActiveTab,
  useQuickLinkEditorHeight,
  useQuickLinks,
  useQuickLinksEditing,
  useQuickLinkTabs,
} from "../../features/quick-links/useQuickLinks";
import { quickLinksInTab } from "../../features/quick-links/quickLinks";
import { addFileShelfPaths, listenFileDrop } from "../../features/file-shelf/api";
import type { IslandMode, IslandPage } from "./types";
import { getAgentStatusLabel, getAgentVisualState } from "../../features/agent-status/status";
import { useAgentStatus } from "../../features/agent-status/useAgentStatus";
import { useIslandSettings } from "../../features/appearance/useIslandSettings";
import { ClipboardHistoryPanel } from "../../features/clipboard/ClipboardHistoryPanel";
import { useClipboardHistory } from "../../features/clipboard/useClipboardHistory";
import { MusicPlayerPanel } from "../../features/media/MusicPlayerPanel";
// Imported after the page panels so its CSS keeps its place in the cascade.
import { IslandShell } from "./IslandShell";
import { useMediaState } from "../../features/media/useMediaState";
import { useTodos } from "../../features/todos/useTodos";
import { useIslandWindow } from "./useIslandWindow";
import { getExpandedIslandHeight } from "./expandedHeight";
import { getIslandStageStyle } from "./stageStyle";
import { useCollapsedTodo } from "./useCollapsedTodo";
import { useAudioHold } from "./useAudioHold";
import { COMPACT_AUDIO_COLLAPSED_ISLAND_WIDTH, REMINDER_COLLAPSED_ISLAND_WIDTH } from "./layout";
import { useIslandKeyboard } from "./useIslandKeyboard";
import { useIslandNavigation } from "./useIslandNavigation";
import { RemindersPanel } from "../../features/reminders/RemindersPanel";
import { reminderCountdown } from "../../features/reminders/reminders.ts";
import { useReminders } from "../../features/reminders/useReminders.ts";
// Must stay the last import: IslandApp.css overrides the feature styles above.
import "./IslandApp.css";

export function IslandApp() {
  const t = useTranslation();
  const {
    mode,
    isTucked,
    page,
    setPage,
    collapseIsland,
    tuckIsland,
    revealIsland,
    openIslandPage,
    toggleClipboardHistory,
  } = useIslandNavigation();
  const reminders = useReminders();
  const qqNotifications = useQQNotifications(mode === "collapsed" && !isTucked);
  const telegramNotifications = useTelegramNotifications(mode === "collapsed" && !isTucked);
  const wechatReminders = useWeChatReminders(mode === "collapsed" && !isTucked);
  const qqMail = useQQMail(mode === "collapsed" && !isTucked);
  const [messageSource, setMessageSource] = useState<MessageView>("qq");
  const {
    mediaState,
    isMediaTrackChanging,
    mediaCommandError,
    musicSourcePriority,
    runMediaCommand,
    reorderMusicSource,
    removeMusicSource,
  } = useMediaState();
  const audioHoldActive = useAudioHold(
    mediaState.audioActive || mediaState.playbackStatus === "playing",
  );
  const [musicSettingsOpen, setMusicSettingsOpen] = useState(false);
  const agentStatus = useAgentStatus();
  const [settings, setSettings] = useIslandSettings();

  const openSavePathSettings = useCallback(() => {
    openSettingsWindow("savePath");
  }, []);

  const { todos, activeTodoId, todoPageMode, notebookProps } = useTodos({
    carryOverIncompleteTodos: settings.carryOverIncompleteTodos,
    onStartTodo: collapseIsland,
    onMissingSaveDirectory: openSavePathSettings,
  });

  const hasMessagePreview = Boolean(
    qqNotifications.preview ||
      telegramNotifications.preview ||
      wechatReminders.previewReceivedAt !== null ||
    qqMail.preview,
  );
  const upcomingReminder = reminders.nextReminder;
  const reminderCountdownText = upcomingReminder
    ? reminderCountdown(upcomingReminder.nextAt - reminders.now)
    : null;
  const reminderSummaryText = !hasMessagePreview && upcomingReminder && reminderCountdownText
    ? `${t.reminders.nextLabel} ${reminderCountdownText}${t.reminders.countdown}`
    : null;
  const upcomingReminderForShell = !hasMessagePreview && upcomingReminder && reminderCountdownText
    ? { label: t.reminders.nextLabel, countdown: reminderCountdownText }
    : null;
  const {
    collapsedTaskTitle,
    collapsedTodoCount,
    collapsedRunningText,
    collapsedIslandWidth: todoCollapsedIslandWidth,
  } =
    useCollapsedTodo(
      todos,
      activeTodoId,
      settings,
      mode !== "collapsed" || isTucked || !settings.showCollapsedText ||
        hasMessagePreview,
      hasMessagePreview,
      reminderSummaryText,
    );
  const hasHigherPriorityText = settings.showCollapsedText
    && (collapsedRunningText !== null || upcomingReminder !== null);
  const compactAudio = audioHoldActive && !hasMessagePreview && !hasHigherPriorityText;
  const reminderVisible = Boolean(reminderSummaryText) && settings.showCollapsedText && collapsedRunningText === null;
  const collapsedIslandWidth =
    mode === "collapsed" && compactAudio
      ? COMPACT_AUDIO_COLLAPSED_ISLAND_WIDTH
      : reminderVisible
        ? Math.max(todoCollapsedIslandWidth, REMINDER_COLLAPSED_ISLAND_WIDTH)
        : todoCollapsedIslandWidth;
  const { links: quickLinks } = useQuickLinks();
  const quickLinkTabs = useQuickLinkTabs();
  const activeQuickLinkTabId = useQuickLinkActiveTab();
  const quickLinksEditing = useQuickLinksEditing() !== null;
  const quickLinksEditorHeight = useQuickLinkEditorHeight();
  const activeQuickLinkTab =
    quickLinkTabs.find((tab) => tab.id === activeQuickLinkTabId) ?? quickLinkTabs[0];
  const quickLinksHeight =
    page === "quickLinks"
      ? getQuickLinksIslandHeight(
          quickLinksInTab(quickLinks, quickLinkTabs, activeQuickLinkTab.id).length,
          false,
          quickLinksEditing,
          quickLinksEditorHeight,
        )
      : undefined;

  const expandedIslandHeight = getExpandedIslandHeight({
    page,
    todoPageMode,
    todos,
    musicSettingsOpen,
    hasMediaCommandError: Boolean(mediaCommandError),
    messageSource,
    isReadingMail: Boolean(qqMail.selectedMail),
    quickLinksHeight,
  });
  const stageStyle = useMemo(
    () => getIslandStageStyle(settings, mode, collapsedIslandWidth, expandedIslandHeight),
    [collapsedIslandWidth, expandedIslandHeight, mode, settings],
  );

  useIdleTuck(settings.autoTuck, settings.autoTuckSeconds, isTucked, `${mode}:${page}`, tuckIsland);
  const reminderAlertKey = reminders.alert ? `${reminders.alert.reminderId}:${reminders.alert.startedAt}` : null;
  const openedReminderAlertRef = useRef<string | null>(null);
  const reminderReturnRef = useRef<{ mode: IslandMode; page: IslandPage; isTucked: boolean } | null>(null);
  useEffect(() => {
    if (reminderAlertKey) {
      if (openedReminderAlertRef.current === reminderAlertKey) return;
      openedReminderAlertRef.current = reminderAlertKey;
      if (!reminderReturnRef.current) reminderReturnRef.current = { mode, page, isTucked };
      openIslandPage("reminders");
      return;
    }
    openedReminderAlertRef.current = null;
    const previous = reminderReturnRef.current;
    reminderReturnRef.current = null;
    if (!previous) return;
    if (previous.mode === "expanded") {
      setPage(previous.page);
      openIslandPage(previous.page);
    } else {
      setPage(previous.page);
      if (previous.isTucked) tuckIsland();
      else collapseIsland();
    }
  }, [reminderAlertKey, mode, page, isTucked, openIslandPage, setPage, tuckIsland, collapseIsland]);

  const closeMailReader = qqMail.closeReader;
  const openMessages = useCallback((source: MessageSource) => {
    closeMailReader();
    setMessageSource(source);
    openIslandPage("qq");
  }, [closeMailReader, openIslandPage]);

  const navRef = useRef({ mode, page, isTucked });
  navRef.current = { mode, page, isTucked };
  const dropRestoreRef = useRef<{
    mode: IslandMode;
    page: IslandPage;
    isTucked: boolean;
  } | null>(null);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listenFileDrop((event) => {
      if (event.type === "enter") {
        const current = navRef.current;
        const shelfOpen = current.mode === "expanded" && current.page === "shelf";
        if (!shelfOpen && !dropRestoreRef.current) {
          dropRestoreRef.current = {
            mode: current.mode,
            page: current.page,
            isTucked: current.isTucked,
          };
          openIslandPage("shelf");
        }
      } else if (event.type === "drop") {
        dropRestoreRef.current = null;
        openIslandPage("shelf");
        void getCurrentWindow().setFocus().catch((error) => {
          console.error("Failed to focus island after file drop", error);
        });
        void addFileShelfPaths(event.paths);
      } else if (dropRestoreRef.current) {
        const restore = dropRestoreRef.current;
        dropRestoreRef.current = null;
        if (restore.isTucked) {
          tuckIsland();
        } else if (restore.mode === "collapsed") {
          collapseIsland();
        } else {
          setPage(restore.page);
        }
      }
    })
      .then((nextUnlisten) => {
        if (disposed) nextUnlisten();
        else unlisten = nextUnlisten;
      })
      .catch((error) => {
        console.error("Failed to listen for dropped files", error);
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [openIslandPage, collapseIsland, tuckIsland, setPage]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listenApprovalRequested(() => {
      if (!disposed) openIslandPage("dsh");
    })
      .then((nextUnlisten) => {
        if (disposed) nextUnlisten();
        else unlisten = nextUnlisten;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [openIslandPage]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenIslandOpenMessages(() => {
      if (!disposed) {
        openMessages(wechatReminders.snapshot.pending ? "wechat" : "qq");
      }
    }).then((nextUnlisten) => {
      if (disposed) {
        nextUnlisten();
      } else {
        unlisten = nextUnlisten;
      }
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [openMessages, wechatReminders.snapshot.pending]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenIslandOpenTranslation(() => {
      if (!disposed) openIslandPage("translation");
    }).then((nextUnlisten) => {
      if (disposed) {
        nextUnlisten();
      } else {
        unlisten = nextUnlisten;
      }
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [openIslandPage]);

  const {
    clipboardHistory,
    copyClipboardHistoryItem,
    toggleClipboardHistoryFavorite,
    updateClipboardHistoryItemNote,
    deleteClipboardHistoryItem,
    clearClipboardHistoryItems,
  } = useClipboardHistory(toggleClipboardHistory);

  useEffect(() => {
    if (page !== "music") {
      setMusicSettingsOpen(false);
    }
  }, [page]);

  const {
    isPositionDetached,
    nativeGlassState,
    startIslandDrag,
  } = useIslandWindow({
    mode,
    isTucked,
    settings,
    setSettings,
    expandedIslandHeight,
    collapsedIslandWidth,
    onCollapse: collapseIsland,
  });

  useIslandKeyboard(
    clipboardHistory.settings.shortcutEnabled,
    clipboardHistory.settings.shortcut,
    toggleClipboardHistory,
    collapseIsland,
  );

  const agentVisualState = useMemo(
    () => getAgentVisualState(agentStatus),
    [agentStatus],
  );
  const agentStatusLabel = useMemo(
    () => getAgentStatusLabel(agentStatus, t),
    [agentStatus, t],
  );

  return (
    <main className={`stage stage--font-${settings.fontFamily}`} style={stageStyle}>
      <IslandShell
        qqMail={qqMail}
        qqNotifications={qqNotifications}
        telegramNotifications={telegramNotifications}
        wechatReminders={wechatReminders}
        onOpenMessages={openMessages}
        mode={mode}
        page={page}
        appearanceMode={settings.appearanceMode}
        nativeGlassState={nativeGlassState}
        isTucked={isTucked}
        isDetached={isPositionDetached || settings.marginY > 0}
        showTitle={settings.showTitle}
        showCollapsedText={settings.showCollapsedText}
        messagePopup={settings.messagePopup}
        messagePopupSeconds={settings.messagePopupSeconds}
        collapsedTaskTitle={collapsedTaskTitle}
        collapsedRunningText={collapsedRunningText}
        collapsedTodoCount={collapsedTodoCount}
        upcomingReminder={upcomingReminderForShell}
        mediaState={mediaState}
        audioHoldActive={audioHoldActive}
        agentVisualState={agentVisualState}
        agentStatusLabel={agentStatusLabel}
        onOpenPage={openIslandPage}
        onWindowDragStart={startIslandDrag}
        onCollapse={collapseIsland}
        onOpenSettings={openSettingsWindow}
        onReveal={revealIsland}
        onPageChange={setPage}
      >
        {page === "dsh" && <AgentPanel />}
        {page === "qq" && (
          <div className="message-panel">
            <MessagesPanel qqMail={qqMail} qqNotifications={qqNotifications} telegramNotifications={telegramNotifications} wechatReminders={wechatReminders} source={messageSource} onSourceChange={openMessages} />
          </div>
        )}
        {page === "music" && (
          <MusicPlayerPanel
            mediaState={mediaState}
            isTrackChanging={isMediaTrackChanging}
            commandError={mediaCommandError}
            sourcePriority={musicSourcePriority}
            settingsOpen={musicSettingsOpen}
            onToggleSettings={() => setMusicSettingsOpen((open) => !open)}
            onPlayPause={() => void runMediaCommand("media_play_pause")}
            onNext={() => void runMediaCommand("media_next")}
            onPrevious={() => void runMediaCommand("media_previous")}
            onReorderSource={reorderMusicSource}
            onRemoveSource={removeMusicSource}
          />
        )}
        {page === "translation" && <TranslationPanel />}
        {page === "calendar" && (
          <TodoCalendarPanel
            today={notebookProps.currentDate}
            todos={notebookProps.todos}
            dailyNote={notebookProps.dailyNote}
            archives={notebookProps.archives}
          />
        )}
        {page === "shelf" && <FileShelfPanel />}
        {page === "quickLinks" && <QuickLinksIslandPanel />}
        {page === "battery" && <BatteryPanel />}
        {page === "reminders" && <RemindersPanel controller={reminders} />}
        {page === "clipboard" && (
          <ClipboardHistoryPanel
            snapshot={clipboardHistory}
            onCopyItem={copyClipboardHistoryItem}
            onToggleFavorite={(id) => void toggleClipboardHistoryFavorite(id)}
            onUpdateNote={updateClipboardHistoryItemNote}
            onDeleteItem={(id) => void deleteClipboardHistoryItem(id)}
            onClear={() => void clearClipboardHistoryItems()}
          />
        )}
        {page === "todo" && (
          <TodoNotebook
            {...notebookProps}
            enableTodoReorder={settings.enableTodoReorder}
          />
        )}
      </IslandShell>
    </main>
  );
}
