import {
  AlarmClock,
  Bot,
  BatteryMedium,
  Bell,
  CalendarDays,
  CircleDot,
  Clipboard,
  FolderInput,
  Languages,
  Link2,
  ListChecks,
  Music2,
  Settings,
} from "lucide-react";
import type { AgentVisualState } from "../../features/agent-status/status";
import { useTranslation } from "../../i18n";
import type { IslandPage } from "./types";
import type { MessageSource } from "../../features/messages/messagePreview";
import "./IslandHeader.css";

type IslandHeaderProps = {
  page: IslandPage;
  showTitle: boolean;
  agentVisualState: AgentVisualState;
  agentStatusLabel: string;
  onPageChange: (page: IslandPage) => void;
  onOpenMessages: (source: MessageSource) => void;
  onCollapse: () => void;
  onOpenSettings: () => void;
};

/** Header of the expanded island: agent status, page dots, collapse target and window actions. */
export function IslandHeader({
  page,
  showTitle,
  agentVisualState,
  agentStatusLabel,
  onPageChange,
  onOpenMessages,
  onCollapse,
  onOpenSettings,
}: IslandHeaderProps) {
  const t = useTranslation();
  const agentStatusIconClassName = [
    "island__agent-status-icon",
    `island__agent-status-icon--${agentVisualState}`,
  ].join(" ");

  return (
    <header className="island__header">
      <div className="island__title">
        <CircleDot
          className={agentStatusIconClassName}
          size={16}
          strokeWidth={2.2}
          aria-label={agentStatusLabel}
        />
        {showTitle && <span>习嘉禾</span>}
      </div>

      <div
        className="editor-dots"
        aria-label={t.island.editor}
      >
        <button
          className={`dot-button dot-button--todo ${
            page === "todo" ? "dot-button--active" : ""
          }`}
          type="button"
          title={t.island.todoList}
          aria-label={t.island.todoList}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("todo");
          }}
        >
          <ListChecks size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--dsh ${
            page === "dsh" ? "dot-button--active" : ""
          }`}
          type="button"
          title={t.agent.panelTitle}
          aria-label={t.agent.panelTitle}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("dsh");
          }}
        >
          <Bot size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--quick-links ${
            page === "quickLinks" ? "dot-button--active" : ""
          }`}
          type="button"
          title={t.quickLinks.panelTitle}
          aria-label={t.quickLinks.panelTitle}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("quickLinks");
          }}
        >
          <Link2 size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--shelf ${
            page === "shelf" ? "dot-button--active" : ""
          }`}
          type="button"
          title={t.fileShelf.title}
          aria-label={t.fileShelf.title}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("shelf");
          }}
        >
          <FolderInput size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--translation ${
            page === "translation" ? "dot-button--active" : ""
          }`}
          type="button"
          title={t.translator.title}
          aria-label={t.translator.title}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("translation");
          }}
        >
          <Languages size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--calendar ${
            page === "calendar" ? "dot-button--active" : ""
          }`}
          type="button"
          title={t.calendar.title}
          aria-label={t.calendar.title}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("calendar");
          }}
        >
          <CalendarDays size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--music ${
            page === "music" ? "dot-button--active" : ""
          }`}
          type="button"
          title={t.island.music}
          aria-label={t.island.music}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("music");
          }}
        >
          <Music2 size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--battery ${
            page === "battery" ? "dot-button--active" : ""
          }`}
          type="button"
          title={t.battery.title}
          aria-label={t.battery.title}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("battery");
          }}
        >
          <BatteryMedium size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--messages ${page === "qq" ? "dot-button--active" : ""}`}
          type="button"
          title={t.messages.title}
          aria-label={t.messages.title}
          onClick={(event) => {
            event.stopPropagation();
            onOpenMessages("telegram");
          }}
        >
          <Bell size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--reminders ${page === "reminders" ? "dot-button--active" : ""}`}
          type="button"
          title={t.reminders.title}
          aria-label={t.reminders.title}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("reminders");
          }}
        >
          <AlarmClock size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className={`dot-button dot-button--clipboard ${
            page === "clipboard" ? "dot-button--active" : ""
          }`}
          type="button"
          title={t.island.clipboardHistory}
          aria-label={t.island.clipboardHistory}
          onClick={(event) => {
            event.stopPropagation();
            onPageChange("clipboard");
          }}
        >
          <Clipboard size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          className="dot-button dot-button--layout"
          type="button"
          title={t.settings.title}
          aria-label={t.settings.title}
          onClick={(event) => {
            event.stopPropagation();
            onOpenSettings();
          }}
        >
          <Settings size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>

      <button
        className="island__collapse-target"
        type="button"
        aria-label={t.island.collapseIsland}
        data-window-drag="false"
        onClick={onCollapse}
      />
    </header>
  );
}
