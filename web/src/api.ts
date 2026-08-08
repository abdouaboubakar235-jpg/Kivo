import type { Agent, AgentsResponse, AskResponse, Connector, LogEntry, Settings, SubAgent } from './types';

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  agents: () => req<AgentsResponse>('/agents'),
  updateAgent: (id: string, patch: Partial<Pick<Agent, 'enabled' | 'permissions'>>) =>
    req<Agent>(`/agents/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  updateSubAgent: (id: string, subId: string, patch: Partial<Pick<SubAgent, 'enabled' | 'connectorIds'>>) =>
    req<SubAgent>(`/agents/${id}/sub-agents/${subId}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  settings: () => req<Settings>('/settings'),
  saveSettings: (settings: Settings) => req<Settings>('/settings', { method: 'PUT', body: JSON.stringify(settings) }),
  connectors: () => req<Connector[]>('/connectors'),
  createConnector: (c: Pick<Connector, 'id' | 'name' | 'kind' | 'scope' | 'endpoint'>) =>
    req<Connector>('/connectors', { method: 'POST', body: JSON.stringify(c) }),
  updateConnector: (id: string, patch: Partial<Connector>) =>
    req<Connector>(`/connectors/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteConnector: (id: string) => req<void>(`/connectors/${id}`, { method: 'DELETE' }),
  healthCheck: () => req<Connector[]>('/connectors/health-check', { method: 'POST', body: '{}' }),
  ask: (query: string, conversationId?: string) =>
    req<AskResponse>('/ask', { method: 'POST', body: JSON.stringify({ query, conversationId }) }),
  logs: (conversationId?: string) =>
    req<LogEntry[]>(`/logs${conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : ''}`),
};
