import type { AgentVisualState } from "../../features/agent-status/status";
import type { MediaState } from "../../features/media/api";
import { CollapsedMessageContent } from "../../features/messages/CollapsedMessageContent";
import { MessageSourceIcon } from "../../features/messages/MessageSourceIcon";
// After CollapsedMessageContent, matching the original stylesheet order.
import { AudioSourceBadge } from "../../features/media/AudioSourceBadge";
import { MusicWaveButton } from "../../features/media/MusicWaveButton";
import { messagePreviewText, type MessagePreview, type MessageSource } from "../../features/messages/messagePreview";
import type { QQMailController } from "../../features/messages/qq-mail/QQMail";
import type { QQNotificationsController } from "../../features/messages/qq-notifications/QQNotifications";
import type { TelegramNotificationsController } from "../../features/messages/telegram/useTelegramNotifications";
import type { WeChatRemindersController } from "../../features/messages/wechat/WeChatReminders";

import { useTranslation } from "../../i18n";
import type { IslandPage } from "./types";
import { useWindowDragGesture } from "./useWindowDragGesture";
import "./IslandCollapsedBar.css";

type IslandCollapsedBarProps = {
  qqMail: QQMailController;
  qqNotifications: QQNotificationsController;
  telegramNotifications: TelegramNotificationsController;
  wechatReminders: WeChatRemindersController;
  preview: MessagePreview | null;
  page: IslandPage;
  isExpanded: boolean;
  isTucked: boolean;
  showTitle: boolean;
  showCollapsedText: boolean;
  collapsedLabel: string;
  collapsedTaskTitle: string | null;
  collapsedRunningText: string | null;
  collapsedTodoCount: number | null;
  upcomingReminder: { label: string; countdown: string } | null;
  mediaState: MediaState;
  audioHoldActive: boolean;
  agentVisualState: AgentVisualState;
  agentStatusLabel: string;
  onOpenPage: (page: IslandPage) => void;
  onOpenMessages: (source: MessageSource) => void;
  onWindowDragStart: () => void;
};

/** The collapsed island: agent pulse, todo or message summary, mail badge, music button and tuck handle. */
export function IslandCollapsedBar({
  qqMail,
  qqNotifications,
  telegramNotifications,
  wechatReminders,
  preview,
  page,
  isExpanded,
  isTucked,
  showTitle,
  showCollapsedText,
  collapsedLabel,
  collapsedTaskTitle,
  collapsedTodoCount,
  collapsedRunningText,
  upcomingReminder,
  mediaState,
  audioHoldActive,
  agentVisualState,
  agentStatusLabel,
  onOpenPage,
  onOpenMessages,
  onWindowDragStart,
}: IslandCollapsedBarProps) {
  const t = useTranslation();
  const { didDragRef, prepareWindowDrag, handleWindowDragMove, cancelWindowDrag } =
    useWindowDragGesture(isTucked, onWindowDragStart);
  const isMusicPlaying = mediaState.playbackStatus === "playing";
  // 有消息时音频让位，消息动画优先
  // 没有音频设备时峰值恒为 0，用媒体会话的播放状态兜底，保证有声音就有波形
  const showHigherPriorityText = showCollapsedText && (collapsedRunningText !== null || upcomingReminder !== null);
  const showWave = audioHoldActive && !preview && !showHigherPriorityText;
  const compactAudio = showWave;
  const showReminderText = showCollapsedText && !showWave && collapsedRunningText === null && upcomingReminder !== null;
  const showTodoText = showCollapsedText && !showWave && (collapsedRunningText !== null || upcomingReminder === null);
  const pulseClassName = [
    "island__pulse",
    `island__pulse--agent-${agentVisualState}`,
  ].join(" ");
  return (
    <div
      className="island__collapsed"
      data-audio={showWave ? "on" : "off"}
      data-audio-compact={compactAudio ? "on" : "off"}
      data-src={mediaState.sourceApp ?? "null"}
      data-sessions={mediaState.sessions.length}
      aria-hidden={isExpanded}
      inert={isExpanded}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onOpenPage(page);
        }
      }}
    >
      <button
        className="island__open-button"
        type="button"
        aria-label={preview ? t.messages.openPreview(messagePreviewText(preview, t.messages), t.messages.sourceLabels[preview.source]) : t.messages.expand(collapsedLabel)}
        aria-expanded={preview ? undefined : isExpanded}
        aria-controls={preview ? undefined : "island-panel"}
        onPointerDown={prepareWindowDrag}
        onPointerMove={handleWindowDragMove}
        onPointerUp={cancelWindowDrag}
        onPointerCancel={cancelWindowDrag}
        onClick={(event) => {
          if (event.detail === 0 || !didDragRef.current) {
            if (preview) {
              if (preview.source === "qqMail" && qqMail.preview) {
                onOpenMessages("qqMail");
                void qqMail.readMail(qqMail.preview);
                return;
              }
              if (preview.source === "telegram") {
                void telegramNotifications.openTelegram().then((opened) => {
                  if (!opened) onOpenMessages("telegram");
                });
                return;
              }
              const open = preview.source === "qq" ? qqNotifications.openQQ : wechatReminders.openWeChat;
              void open().then((opened) => {
                if (opened === false) onOpenMessages(preview.source);
              });
            } else {
              onOpenPage(page);
            }
          }
        }}
      >
        <span className={pulseClassName} title={agentStatusLabel} />
        <CollapsedMessageContent preview={preview} enabled={!isExpanded && !isTucked}>
          {(showTodoText || showReminderText) && showTitle && (
            <span className="island__brand">习嘉禾</span>
          )}
          {showReminderText && upcomingReminder && (
            <span className="island__reminder-time">
              {upcomingReminder.label}
            </span>
          )}
          {showReminderText && upcomingReminder && (
            <span className="island__reminder-countdown">
              <span className="island__reminder-digits">{upcomingReminder.countdown}</span>
              <span className="island__reminder-suffix">{t.reminders.countdown}</span>
            </span>
          )}
          {showTodoText && collapsedTodoCount !== null && (
            <span className="island__todo-count">
              {showTitle ? "· " : ""}
              {t.island.pendingTodos(collapsedTodoCount)}
            </span>
          )}
          {showTodoText && collapsedRunningText && (
            <span className="island__running">{collapsedRunningText}</span>
          )}
          {showTodoText && !collapsedRunningText && collapsedTaskTitle && (
            <span className="island__active-task" key={collapsedTaskTitle}>
              {collapsedTaskTitle}
            </span>
          )}
        </CollapsedMessageContent>
      </button>
      {qqMail.preview !== null && (
        <button className="island-message-button island-message-button--compact qq-mail-badge" type="button" aria-label={t.messages.newMailLabel} title={t.messages.openNewMail} onClick={() => onOpenMessages("qqMail")}>
          <MessageSourceIcon source="qqMail" size={16} />
          <span className="island-message-button__dot" aria-hidden="true" />
        </button>
      )}
      {/* 音频来源角标：落在待办文字与波形之间的空白里，与波形同进同退 */}
      <AudioSourceBadge
        sourceApp={mediaState.sourceApp}
        visible={false}
        size={26}
        left={null}
        locked
      />
      {/* 没有声音时整块留白，只有确实检测到音频才出现波形 */}
      <MusicWaveButton
        visible={showWave}
        isPlaying={isMusicPlaying}
        audioPeak={mediaState.audioPeak}
        label={t.island.openMusic}
        bars={compactAudio ? 12 : undefined}
        onClick={() => onOpenPage("music")}
      />
    </div>
  );
}
