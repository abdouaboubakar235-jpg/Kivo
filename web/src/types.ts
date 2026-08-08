export type AgentId = 'master' | 'collect' | 'verify' | 'automation' | 'coding' | 'integration';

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
  status: 'idle' | 'running' | 'disabled' | 'error';
  currentTask: string | null;
  permissions: string[];
  subAgents: SubAgent[];
}

export interface Connector {
  id: string;
  name: string;
  kind: 'mcp' | 'api';
  scope: string;
  endpoint: string;
  enabled: boolean;
  health: 'active' | 'inactive' | 'error';
  quotaLimit: number;
  quotaUsed: number;
  lastError: string | null;
  lastCheckedAt: string | null;
}

export interface Settings {
  allowedDomains: string[];
  apiCallBudget: number;
  minVerificationLevel: number;
  requireVerification: boolean;
  llmProvider: 'anthropic' | 'openai' | 'mock';
  llmModel: string;
}

export interface Finding {
  subAgentId: string;
  subAgentName: string;
  summary: string;
  source: string;
  confidence: number;
}

export interface VerificationReport {
  verdict: 'validated' | 'needs_review' | 'rejected';
  confidence: number;
  checks: { subAgentId: string; subAgentName: string; passed: boolean; justification: string }[];
}

export interface AgentResult {
  agentId: AgentId;
  output: string;
  findings?: Finding[];
  verification?: VerificationReport;
}

export interface AskResponse {
  conversationId: string;
  answer: string;
  routing: { agents: AgentId[]; domains: string[]; reasoning: string; plan: string[] };
  results: AgentResult[];
  verification: VerificationReport | null;
  callsUsed: number;
}

export interface LogEntry {
  id: number;
  conversationId: string;
  ts: string;
  agentId: string;
  level: 'info' | 'warn' | 'error';
  event: string;
  detail: string;
}

export interface AgentsResponse {
  agents: Agent[];
  domains: { id: string; name: string }[];
  verifiers: { id: string; name: string }[];
}
