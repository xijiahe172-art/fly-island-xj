import { ArrowUpRight, KeyRound, Power, RefreshCw, Settings2, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "../../../i18n";
import { MessageSourceIcon } from "../MessageSourceIcon";
import type { TelegramNotificationsController } from "./useTelegramNotifications";

export function TelegramPanel({ controller, navigation }: { controller: TelegramNotificationsController; navigation: ReactNode }) {
  const { snapshot, busy, actionError, setEnabled, requestAccess, openSettings, refresh, clear, openTelegram } = controller;
  const t = useTranslation();
  const needsAccess = snapshot.status === "permissionRequired" || snapshot.status === "permissionDenied";
  const error = actionError || snapshot.error || (needsAccess ? t.qq.status[snapshot.status] : null);

  return (
    <section className="qq-panel" aria-label={t.messages.telegram}>
      <header className="qq-panel__header">
        {navigation}
        <div className="qq-panel__toolbar">
          <button
            className="icon-button message-receiver-toggle"
            type="button"
            role="switch"
            aria-checked={snapshot.enabled}
            aria-label={t.qq.receive}
            title={snapshot.enabled ? t.qq.pause : t.qq.resume}
            disabled={busy}
            onClick={() => void setEnabled(!snapshot.enabled)}
          >
            <Power size={15} strokeWidth={1.8} />
          </button>
          <span className="message-status" data-state={snapshot.status} role="status" aria-label={t.qq.status[snapshot.status]} title={t.qq.status[snapshot.status]} />
          {snapshot.enabled && needsAccess && (
            <button className="icon-button" type="button" title={t.qq.allowLabel} aria-label={t.qq.allowLabel} disabled={busy} onClick={() => void requestAccess()}>
              <KeyRound size={16} strokeWidth={1.8} />
            </button>
          )}
          {snapshot.enabled && (snapshot.status === "permissionDenied" || snapshot.status === "error" || actionError || snapshot.error) && (
            <button className="icon-button" type="button" title={t.qq.settings} aria-label={t.qq.settings} disabled={busy} onClick={() => void openSettings()}>
              <Settings2 size={16} strokeWidth={1.8} />
            </button>
          )}
          <button className="icon-button" type="button" title={t.qq.open} aria-label={t.qq.open} disabled={busy} onClick={() => void openTelegram()}>
            <ArrowUpRight size={16} strokeWidth={1.8} />
          </button>
          <button className="icon-button" type="button" title={t.common.refresh} aria-label={t.qq.refresh} disabled={busy} onClick={() => void refresh()}>
            <RefreshCw size={16} strokeWidth={1.8} />
          </button>
          <button className="icon-button" type="button" title={t.common.clear} aria-label={t.qq.clear} disabled={busy || snapshot.items.length === 0} onClick={() => void clear()}>
            <Trash2 size={16} strokeWidth={1.8} />
          </button>
        </div>
      </header>
      {error && <p className="qq-panel__error" role="alert">{error}</p>}
      <div className="qq-panel__list" role="list" aria-label={t.qq.list} aria-busy={busy}>
        {snapshot.items.length === 0 ? (
          <div className="qq-panel__empty" role="status">
            <span className="message-empty-icon"><MessageSourceIcon source="telegram" size={28} /></span>
            <span>{t.common.noMessages}</span>
          </div>
        ) : snapshot.items.map((item) => (
          <article className="qq-panel__item" key={item.id} role="listitem">
            <button type="button" disabled={busy} onClick={() => void openTelegram()} aria-label={t.qq.openNotification(item.title)}>
              <div className="qq-panel__item-heading">
                <strong>{item.title}</strong>
                <time dateTime={new Date(item.createdAt).toISOString()}>{new Date(item.createdAt).toLocaleTimeString(t.localeTag, { hour: "2-digit", minute: "2-digit" })}</time>
              </div>
              {item.body && <p>{item.body}</p>}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
