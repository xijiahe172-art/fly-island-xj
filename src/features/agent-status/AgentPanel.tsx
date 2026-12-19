import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { RefreshCcw, X } from "lucide-react";
import { useTranslation } from "../../i18n";
import codexIcon from "../../assets/brands/codex.webp";
import claudeIcon from "../../assets/brands/claude-code.png";
import deepseekIcon from "../../assets/brands/deepseek.png";
import {
  getAgentQuotas,
  getDshBalance,
  openAgentSession,
  readExternalAgentSessions,
  readDshSessions,
  type AgentQuotas,
  type AgentUsage,
  type AgentUsageWindow,
  type DshBalance,
  type DshSessionSummary,
  type ExternalAgentSession,
} from "./api";
import "./AgentPanel.css";
import { AgentApprovalPrompt } from "./approvals/AgentApprovalPrompt";

type ProviderId = "codex" | "claudeCode" | "dsh";
const PROVIDER_ICONS: Record<ProviderId, string> = {
  codex: codexIcon,
  claudeCode: claudeIcon,
  dsh: deepseekIcon,
};
const PROVIDER_NAMES: Record<ProviderId, string> = {
  codex: "Codex",
  claudeCode: "Claude",
  dsh: "DeepSeek",
};

function timeAgo(timestamp: number, t: ReturnType<typeof useTranslation>) {
  if (!timestamp) return "";
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return t.dsh.justNow;
  if (minutes < 60) return t.dsh.minutesAgo(minutes);
  return t.dsh.hoursAgo(Math.round(minutes / 60));
}

function formatReset(timestamp: number | null, localeTag: string) {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(localeTag, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
}

function remainingPercent(usage: AgentUsage | null | undefined) {
  if (!usage) return null;
  const window = usage.fiveHour ?? usage.sevenDay ?? usage.models[0] ?? null;
  if (!window) return null;
  return Math.max(0, Math.min(100, Math.round(100 - window.used)));
}

function usageValue(usage: AgentUsage | null | undefined) {
  const percent = remainingPercent(usage);
  return percent === null ? null : percent;
}

export function AgentPanel() {
  const t = useTranslation();
  const [quotas, setQuotas] = useState<AgentQuotas | null>(null);
  const [balance, setBalance] = useState<DshBalance | null>(null);
  const [balanceError, setBalanceError] = useState("");
  const [sessions, setSessions] = useState<DshSessionSummary[]>([]);
  const [externalSessions, setExternalSessions] = useState<ExternalAgentSession[]>([]);
  const [openError, setOpenError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedProvider, setSelectedProvider] = useState<ProviderId | null>(null);

  useEffect(() => {
    let disposed = false;
    const loadQuotas = () => {
      void getAgentQuotas().then((next) => { if (!disposed) setQuotas(next); }).catch(() => { if (!disposed) setQuotas({ codex: null, claudeCode: null }); });
    };
    const loadBalance = () => {
      void getDshBalance().then((next) => { if (!disposed) { setBalance(next); setBalanceError(""); } }).catch((failure) => { if (!disposed) setBalanceError(String(failure)); });
    };
    loadQuotas();
    loadBalance();
    const quotaTimer = window.setInterval(loadQuotas, 30_000);
    const balanceTimer = window.setInterval(loadBalance, 5 * 60_000);
    return () => { disposed = true; window.clearInterval(quotaTimer); window.clearInterval(balanceTimer); };
  }, [refreshKey]);

  useEffect(() => {
    let disposed = false;
    const loadSessions = () => {
      void readExternalAgentSessions(12).then((next) => { if (!disposed) setExternalSessions(next); }).catch(() => { if (!disposed) setExternalSessions([]); });
    };
    loadSessions();
    const timer = window.setInterval(loadSessions, 15_000);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [refreshKey]);

  useEffect(() => {
    let disposed = false;
    const loadSessions = () => {
      void readDshSessions(8).then((next) => { if (!disposed) setSessions(next); }).catch(() => { if (!disposed) setSessions([]); });
    };
    loadSessions();
    const timer = window.setInterval(loadSessions, 5_000);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [refreshKey]);

  const sessionRows = useMemo(() => {
    const dshRows = sessions.map((session, index) => ({
      key: `dsh-${session.id}-${session.updatedAt}-${index}`,
      providerKey: "dsh" as const,
      provider: "DSH",
      id: session.id,
      title: session.title || session.id,
      host: "DSH",
      detail: session.pending ? `${t.agent.dshPending} · ${session.lastUser || session.lastTool || session.model}` : session.lastUser || session.lastTool || session.model,
      reply: null as string | null,
      updatedAt: session.updatedAt,
      pending: session.pending,
    }));
    const externalRows = externalSessions.map((session) => ({
      key: `${session.provider}-${session.id}-${session.updatedAt}`,
      providerKey: session.provider,
      provider: session.provider === "codex" ? "Codex" : "Claude",
      id: session.id,
      title: session.title || session.project || session.id,
      host: session.host || (session.provider === "codex" ? "Codex" : "Claude Code"),
      detail: session.pending ? `${t.agent.dshPending} · ${session.preview || session.project}` : session.reply || session.preview || session.project,
      reply: session.reply,
      updatedAt: session.updatedAt,
      pending: session.pending,
    }));
    return [...dshRows, ...externalRows].sort((left, right) => right.updatedAt - left.updatedAt).slice(0, 12);
  }, [externalSessions, sessions, t.agent.dshPending]);

  const openSession = async (session: (typeof sessionRows)[number]) => {
    setOpenError("");
    try {
      await openAgentSession(session.providerKey, session.id, session.host, session.title);
    } catch (failure) {
      setOpenError(String(failure));
    }
  };

  const codexPercent = usageValue(quotas?.codex);
  const claudePercent = usageValue(quotas?.claudeCode);
  const providers: Array<{
    id: ProviderId;
    percent: number | null;
    value: string;
    sub: string;
    color: string;
  }> = [
    {
      id: "codex",
      percent: codexPercent,
      value: codexPercent === null ? t.agent.noUsageShort : t.agent.remaining(String(codexPercent)),
      sub: quotas?.codex?.plan || "Codex",
      color: "#8ab4ff",
    },
    {
      id: "claudeCode",
      percent: claudePercent,
      value: claudePercent === null ? t.agent.noUsageShort : t.agent.remaining(String(claudePercent)),
      sub: quotas?.claudeCode?.plan || "Claude Code",
      color: "#86dfb0",
    },
    {
      id: "dsh",
      percent: balance?.available ? 100 : null,
      value: balance?.available ? `${balance.currency === "CNY" ? "¥" : `${balance.currency} `}${balance.total}` : t.agent.noUsageShort,
      sub: "DSH · DeepSeek",
      color: "#f6a9cf",
    },
  ];
  const selectedUsage = selectedProvider === "codex" ? quotas?.codex : selectedProvider === "claudeCode" ? quotas?.claudeCode : null;

  const usageDetail = (usage: AgentUsage) => {
    const windows: Array<{ label: string; window: AgentUsageWindow }> = [];
    if (usage.fiveHour) windows.push({ label: t.agent.fiveHour, window: usage.fiveHour });
    if (usage.sevenDay) windows.push({ label: t.agent.weekly, window: usage.sevenDay });
    return windows;
  };

  return (
    <div className="agent-page">
      <AgentApprovalPrompt />
      <div className="agent-page__providers" role="group" aria-label="AI providers">
        {providers.map((provider) => {
          const selected = selectedProvider === provider.id;
          const percent = provider.percent;
          const style = {
            "--agent-ring-color": provider.color,
            "--agent-ring-fill": `${percent ?? 0}%`,
          } as CSSProperties;
          return (
            <button
              key={provider.id}
              type="button"
              className={`agent-provider-card agent-provider-card--${provider.id}${selected ? " agent-provider-card--active" : ""}`}
              style={style}
              aria-pressed={selected}
              title={`${PROVIDER_NAMES[provider.id]} · ${provider.value}`}
              onClick={() => setSelectedProvider(selected ? null : provider.id)}
            >
              <span className="agent-provider-card__ring" aria-hidden="true">
                <span className="agent-provider-card__core">
                  <img src={PROVIDER_ICONS[provider.id]} alt="" draggable={false} />
                </span>
              </span>
              <span className="agent-provider-card__copy">
                <strong>{PROVIDER_NAMES[provider.id]}</strong>
                <span className="agent-provider-card__value">{provider.value}</span>
                <span className="agent-provider-card__sub">{provider.sub}</span>
              </span>
              <span className="agent-provider-card__chevron" aria-hidden="true">⌄</span>
            </button>
          );
        })}
      </div>
      <p className="agent-page__hint">{t.agent.clickHint}</p>

      {selectedProvider && (
        <section className="agent-provider-detail" aria-live="polite">
          <header>
            <span className="agent-provider-detail__title">
              <img src={PROVIDER_ICONS[selectedProvider]} alt="" />
              <strong>{PROVIDER_NAMES[selectedProvider]}</strong>
            </span>
            <button type="button" title={t.common.close} aria-label={t.common.close} onClick={() => setSelectedProvider(null)}>
              <X size={13} />
            </button>
          </header>
          {selectedProvider === "dsh" ? (
            balance?.available ? (
              <div className="agent-provider-detail__rows">
                <div><span>{t.agent.balance}</span><strong>{balance.currency === "CNY" ? "¥" : `${balance.currency} `}{balance.total}</strong></div>
                {balance.updatedAt > 0 && <div><span>{t.agent.updatedAt}</span><em>{formatReset(balance.updatedAt, t.localeTag)}</em></div>}
              </div>
            ) : (
              <p className="agent-provider-detail__empty">{balanceError || t.agent.noBalance}</p>
            )
          ) : selectedUsage ? (
            usageDetail(selectedUsage).length > 0 ? (
              <div className="agent-provider-detail__rows">
                {usageDetail(selectedUsage).map(({ label, window }) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{t.agent.remaining(String(Math.max(0, Math.round(100 - window.used))))}</strong>
                    {window.resetsAt && <em>{t.agent.resetsAt(formatReset(window.resetsAt, t.localeTag))}</em>}
                  </div>
                ))}
                {selectedUsage.plan && <div><span>{t.agent.plan}</span><em>{selectedUsage.plan}</em></div>}
              </div>
            ) : (
              <p className="agent-provider-detail__empty">{t.agent.noUsage}</p>
            )
          ) : (
            <p className="agent-provider-detail__empty">{t.agent.noUsage}</p>
          )}
        </section>
      )}

      <div className="agent-page__body">
        {sessionRows.length === 0 ? (
          <div className="agent-page__empty">
            <span>{t.agent.noSessions}</span>
            <p>{t.agent.noSessionsHint}</p>
          </div>
        ) : (
          <div className="agent-card-list">
            {sessionRows.map((session) => (
              <button
                type="button"
                className={`agent-card agent-card--${session.providerKey}`}
                key={session.key}
                title={session.title}
                onClick={() => void openSession(session)}
              >
                <span className="agent-card__icon" aria-hidden="true">
                  <img src={PROVIDER_ICONS[session.providerKey]} alt="" draggable={false} />
                </span>
                <span className="agent-card__main">
                  <span className="agent-card__head">
                    <strong>{session.title}</strong>
                    <time>{timeAgo(session.updatedAt, t)}</time>
                  </span>
                  <span className="agent-card__meta">
                    {session.provider} · {session.host}
                    {session.pending && <em>{t.agent.dshPending}</em>}
                  </span>
                  <span className="agent-card__body">{session.reply || session.detail}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {openError && <p className="agent-page__error" role="alert">{openError}</p>}
      </div>
      <button type="button" className="agent-page__refresh" onClick={() => setRefreshKey((value) => value + 1)} title={t.common.refresh} aria-label={t.common.refresh}>
        <RefreshCcw size={13} />
      </button>
    </div>
  );
}
