export type AgentId = 'master' | 'collect' | 'verify' | 'automation' | 'coding' | 'integration';

export type AgentStatus = 'idle' | 'running' | 'disabled' | 'error';

export interface SubAgent {
  id: string;
  name: string;
  parentId: AgentId;
  enabled: boolean;
  connectorIds: string[];
}

export interface Agent {
  id: AgentId;
  name: string;
  role: string;
  enabled: boolean;
  status: AgentStatus;
  currentTask: string | null;
  permissions: string[];
  subAgents: SubAgent[];
}

export type ConnectorKind = 'mcp' | 'api';
export type ConnectorHealth = 'active' | 'inactive' | 'error';

export interface Connector {
  id: string;
  name: string;
  kind: ConnectorKind;
  /** Domain slug (sub-agent id) or agent id this connector serves. */
  scope: string;
  endpoint: string;
  enabled: boolean;
  health: ConnectorHealth;
  quotaLimit: number;
  quotaUsed: number;
  lastError: string | null;
  lastCheckedAt: string | null;
}

export interface Settings {
  /** Sub-agent ids of Agent 1 the master is allowed to route to. Empty = all. */
  allowedDomains: string[];
  /** Max LLM/API calls allowed per conversation turn. */
  apiCallBudget: number;
  /** Minimum verification confidence (0-1) required before an answer is validated. */
  minVerificationLevel: number;
  /** Force Agent 2 to run on every answer. */
  requireVerification: boolean;
  llmProvider: 'anthropic' | 'openai' | 'mock';
  llmModel: string;
}

export type VerificationVerdict = 'validated' | 'needs_review' | 'rejected';

export interface Finding {
  subAgentId: string;
  subAgentName: string;
  summary: string;
  source: string;
  confidence: number;
}

export interface VerificationReport {
  verdict: VerificationVerdict;
  confidence: number;
  checks: { subAgentId: string; subAgentName: string; passed: boolean; justification: string }[];
}

export interface RoutingDecision {
  agents: AgentId[];
  domains: string[];
  reasoning: string;
  plan: string[];
}

export interface AgentResult {
  agentId: AgentId;
  output: string;
  findings?: Finding[];
  verification?: VerificationReport;
  meta?: Record<string, string | number | boolean>;
}

export interface LogEntry {
  id: number;
  conversationId: string;
  ts: string;
  agentId: AgentId | 'system';
  level: 'info' | 'warn' | 'error';
  event: string;
  detail: string;
}

export interface Message {
  id: number;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  ts: string;
}
