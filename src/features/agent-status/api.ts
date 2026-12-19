import { invoke } from "@tauri-apps/api/core";

// 与 src-tauri/src/agent_status/snapshot.rs 中的 AgentTaskStatus、AgentStatusSnapshot，以及 agent_status/mod.rs 中的 AgentHooksInstallResult 对应。
export type AgentProvider = "codex" | "claudeCode";
export type AgentTaskPhase = "idle" | "running" | "completed" | "failed" | "stale";

export type AgentTaskStatus = {
  phase: AgentTaskPhase;
  taskId?: string;
  updatedAt: number;
};

export type AgentStatusSnapshot = Record<AgentProvider, AgentTaskStatus> & {
  updatedAt: number;
  statusPath: string;
};

export type AgentHooksInstallResult = {
  scriptsDir: string;
  statusPath: string;
  codexConfigPath: string;
  claudeConfigPath: string;
  installedAt: number;
};

export type AgentUsageWindow = {
  name: string;
  used: number;
  resetsAt: number | null;
};

export type AgentUsage = {
  updatedAt: number | null;
  fiveHour: AgentUsageWindow | null;
  sevenDay: AgentUsageWindow | null;
  models: AgentUsageWindow[];
  plan: string | null;
  source: string;
};

export type AgentQuotas = {
  codex: AgentUsage | null;
  claudeCode: AgentUsage | null;
};

export type DshBalance = {
  available: boolean;
  currency: string;
  total: string;
  granted: string;
  toppedUp: string;
  updatedAt: number;
};

export type DshSessionSummary = {
  id: string;
  title: string;
  model: string;
  updatedAt: number;
  lastUser: string;
  lastTool: string;
  pending: boolean;
};

export type ExternalAgentSession = {
  provider: "codex" | "claudeCode";
  id: string;
  title: string;
  project: string;
  reply: string | null;
  preview: string;
  updatedAt: number;
  host: string;
  pending: boolean;
};

export function getAgentStatus() {
  return invoke<AgentStatusSnapshot>("get_agent_status");
}

export function clearAgentProviderStatus(provider: AgentProvider) {
  return invoke<AgentStatusSnapshot>("clear_agent_status", { provider });
}

export function installAgentStatusHooks() {
  return invoke<AgentHooksInstallResult>("install_agent_status_hooks");
}

export function getAgentQuotas() {
  return invoke<AgentQuotas>("get_agent_quotas");
}

export function getDshBalance() {
  return invoke<DshBalance | null>("get_dsh_balance");
}

export function readDshSessions(limit = 8) {
  return invoke<DshSessionSummary[]>("read_dsh_sessions", { limit });
}

export function readExternalAgentSessions(limit = 12) {
  return invoke<ExternalAgentSession[]>("read_external_agent_sessions", { limit });
}

export function openAgentSession(
  provider: "dsh" | "codex" | "claudeCode",
  id: string,
  host: string,
  title?: string,
) {
  return invoke<void>("open_agent_session", { provider, id, host, title });
}
