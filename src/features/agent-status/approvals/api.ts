import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type AgentApprovalRequest = {
  id: number;
  agent: "claudeCode" | "codex";
  kind: "permission" | "question";
  sessionId: string;
  cwd: string | null;
  toolName: string;
  toolInput: unknown;
  permissionSuggestions: unknown | null;
  receivedAt: number;
};

export type AgentApprovalDecision = "allow" | "deny" | "allowAlways" | "terminal";

const REQUESTED_EVENT = "agent-approval-requested";
const CLOSED_EVENT = "agent-approval-closed";

export function getPendingApprovals() {
  return invoke<AgentApprovalRequest[]>("agent_approval_pending");
}

export function decideApproval(id: number, decision: AgentApprovalDecision) {
  return invoke<void>("agent_approval_decide", {
    id,
    decision,
    message: null,
    answers: null,
  });
}

export function listenApprovalRequested(handler: (request: AgentApprovalRequest) => void): Promise<UnlistenFn> {
  return listen<AgentApprovalRequest>(REQUESTED_EVENT, (event) => handler(event.payload));
}

export function listenApprovalClosed(handler: (id: number) => void): Promise<UnlistenFn> {
  return listen<{ id: number }>(CLOSED_EVENT, (event) => handler(event.payload.id));
}
