import { useEffect, useState } from "react";
import { useTranslation } from "../../../i18n";
import {
  decideApproval,
  getPendingApprovals,
  listenApprovalClosed,
  listenApprovalRequested,
  type AgentApprovalDecision,
  type AgentApprovalRequest,
} from "./api";
import "./AgentApprovalPrompt.css";

function previewInput(input: unknown) {
  let text = "";
  if (typeof input === "string") text = input;
  else {
    try {
      text = JSON.stringify(input, null, 2);
    } catch {
      text = String(input);
    }
  }
  return text.length > 900 ? `${text.slice(0, 900)}…` : text;
}

export function AgentApprovalPrompt() {
  const t = useTranslation();
  const [pending, setPending] = useState<AgentApprovalRequest[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let disposed = false;
    let unlistenRequested: (() => void) | null = null;
    let unlistenClosed: (() => void) | null = null;
    const remove = (id: number) => setPending((items) => items.filter((item) => item.id !== id));
    void getPendingApprovals()
      .then((items) => {
        if (!disposed) setPending(items);
      })
      .catch(() => {});
    void listenApprovalRequested((request) => {
      if (disposed) return;
      setPending((items) =>
        items.some((item) => item.id === request.id) ? items : [...items, request],
      );
    }).then((unlisten) => {
      if (disposed) unlisten();
      else unlistenRequested = unlisten;
    });
    void listenApprovalClosed(remove).then((unlisten) => {
      if (disposed) unlisten();
      else unlistenClosed = unlisten;
    });
    return () => {
      disposed = true;
      unlistenRequested?.();
      unlistenClosed?.();
    };
  }, []);

  if (pending.length === 0) return null;
  const current = pending[0];

  const decide = async (decision: AgentApprovalDecision) => {
    setSubmitting(true);
    setError("");
    try {
      await decideApproval(current.id, decision);
      setPending((items) => items.filter((item) => item.id !== current.id));
    } catch (failure) {
      setError(String(failure) || t.agent.approvalFailed);
    } finally {
      setSubmitting(false);
    }
  };

  const isQuestion = current.kind === "question";
  return (
    <section className={`agent-approval ${isQuestion ? "agent-approval--question" : ""}`}>
      <header className="agent-approval__head">
        <div>
          <strong>{isQuestion ? t.agent.approvalQuestion : t.agent.approvalTitle}</strong>
          <span>
            {current.agent === "codex" ? "Codex" : "Claude Code"}
            {current.toolName ? ` · ${current.toolName}` : ""}
          </span>
        </div>
        {pending.length > 1 && <em>+{pending.length - 1}</em>}
      </header>
      {isQuestion ? (
        <p className="agent-approval__hint">{t.agent.approvalQuestionHint}</p>
      ) : (
        <pre className="agent-approval__input">{previewInput(current.toolInput)}</pre>
      )}
      <div className="agent-approval__actions">
        {!isQuestion && (
          <>
            <button
              type="button"
              className="agent-approval__allow"
              disabled={submitting}
              onClick={() => void decide("allow")}
            >
              {submitting ? t.agent.approvalSubmitting : t.agent.approvalAllow}
            </button>
            <button
              type="button"
              className="agent-approval__deny"
              disabled={submitting}
              onClick={() => void decide("deny")}
            >
              {t.agent.approvalDeny}
            </button>
            {current.agent === "claudeCode" && current.permissionSuggestions != null && (
              <button
                type="button"
                className="agent-approval__always"
                disabled={submitting}
                onClick={() => void decide("allowAlways")}
              >
                {t.agent.approvalAllowAlways}
              </button>
            )}
          </>
        )}
        <button
          type="button"
          className="agent-approval__terminal"
          disabled={submitting}
          onClick={() => void decide("terminal")}
        >
          {t.agent.approvalTerminal}
        </button>
      </div>
      {error && (
        <p className="agent-approval__error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
