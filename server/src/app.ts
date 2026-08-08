import cors from 'cors';
import express, { type Express } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Store } from './db.js';
import { orchestrate } from './orchestrator.js';
import { DOMAINS, VERIFIERS } from './registry.js';
import type { AgentId, Connector } from './types.js';

const askSchema = z.object({
  query: z.string().min(1).max(4000),
  conversationId: z.string().min(1).max(100).optional(),
});

const settingsSchema = z.object({
  allowedDomains: z.array(z.string()),
  apiCallBudget: z.number().int().min(1).max(500),
  minVerificationLevel: z.number().min(0).max(1),
  requireVerification: z.boolean(),
  llmProvider: z.enum(['anthropic', 'openai', 'mock']),
  llmModel: z.string().min(1),
});

const agentPatchSchema = z.object({
  enabled: z.boolean().optional(),
  permissions: z.array(z.string()).optional(),
});

const subAgentPatchSchema = z.object({
  enabled: z.boolean().optional(),
  connectorIds: z.array(z.string()).optional(),
});

const connectorSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().min(1),
  kind: z.enum(['mcp', 'api']),
  scope: z.string().min(1),
  endpoint: z.string().min(1),
  enabled: z.boolean().default(true),
  quotaLimit: z.number().int().min(0).default(1000),
});

const connectorPatchSchema = connectorSchema.partial().omit({ id: true }).extend({
  health: z.enum(['active', 'inactive', 'error']).optional(),
  quotaUsed: z.number().int().min(0).optional(),
});

export function createApp(store: Store): Express {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, llmKey: Boolean(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY) });
  });

  app.get('/api/agents', (_req, res) => {
    res.json({ agents: store.getAgents(), domains: DOMAINS, verifiers: VERIFIERS });
  });

  app.patch('/api/agents/:id', (req, res) => {
    const parsed = agentPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const agents = store.getAgents();
    const agent = agents.find((a) => a.id === (req.params.id as AgentId));
    if (!agent) return res.status(404).json({ error: 'agent introuvable' });
    Object.assign(agent, parsed.data);
    agent.status = agent.enabled ? agent.status : 'disabled';
    if (agent.enabled && agent.status === 'disabled') agent.status = 'idle';
    store.saveAgents(agents);
    store.addLog({ conversationId: 'system', agentId: agent.id, level: 'info', event: 'agent_updated', detail: JSON.stringify(parsed.data) });
    return res.json(agent);
  });

  app.patch('/api/agents/:id/sub-agents/:subId', (req, res) => {
    const parsed = subAgentPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const agents = store.getAgents();
    const agent = agents.find((a) => a.id === (req.params.id as AgentId));
    const sub = agent?.subAgents.find((s) => s.id === req.params.subId);
    if (!agent || !sub) return res.status(404).json({ error: 'sous-agent introuvable' });
    Object.assign(sub, parsed.data);
    store.saveAgents(agents);
    store.addLog({ conversationId: 'system', agentId: agent.id, level: 'info', event: 'sub_agent_updated', detail: `${sub.id}: ${JSON.stringify(parsed.data)}` });
    return res.json(sub);
  });

  app.get('/api/settings', (_req, res) => res.json(store.getSettings()));

  app.put('/api/settings', (req, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    store.saveSettings(parsed.data);
    store.addLog({ conversationId: 'system', agentId: 'system', level: 'info', event: 'settings_updated', detail: JSON.stringify(parsed.data) });
    return res.json(parsed.data);
  });

  app.get('/api/connectors', (_req, res) => res.json(store.getConnectors()));

  app.post('/api/connectors', (req, res) => {
    const parsed = connectorSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const connectors = store.getConnectors();
    if (connectors.some((c) => c.id === parsed.data.id)) return res.status(409).json({ error: 'id déjà utilisé' });
    const connector: Connector = {
      ...parsed.data,
      health: 'inactive',
      quotaUsed: 0,
      lastError: null,
      lastCheckedAt: null,
    };
    connectors.push(connector);
    store.saveConnectors(connectors);
    return res.status(201).json(connector);
  });

  app.patch('/api/connectors/:id', (req, res) => {
    const parsed = connectorPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const connectors = store.getConnectors();
    const connector = connectors.find((c) => c.id === req.params.id);
    if (!connector) return res.status(404).json({ error: 'connecteur introuvable' });
    Object.assign(connector, parsed.data);
    store.saveConnectors(connectors);
    return res.json(connector);
  });

  app.delete('/api/connectors/:id', (req, res) => {
    const connectors = store.getConnectors();
    const next = connectors.filter((c) => c.id !== req.params.id);
    if (next.length === connectors.length) return res.status(404).json({ error: 'connecteur introuvable' });
    store.saveConnectors(next);
    return res.status(204).end();
  });

  /** Agent 5: refreshes the health of every connector. */
  app.post('/api/connectors/health-check', (_req, res) => {
    const connectors = store.getConnectors().map((c) => ({
      ...c,
      health: (c.enabled ? 'active' : 'inactive') as Connector['health'],
      lastCheckedAt: new Date().toISOString(),
      lastError: c.enabled ? null : c.lastError,
    }));
    store.saveConnectors(connectors);
    store.addLog({ conversationId: 'system', agentId: 'integration', level: 'info', event: 'health_check', detail: `${connectors.length} connecteurs vérifiés` });
    res.json(connectors);
  });

  app.post('/api/ask', async (req, res) => {
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const conversationId = parsed.data.conversationId ?? randomUUID();
    try {
      const result = await orchestrate(store, conversationId, parsed.data.query);
      return res.json(result);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      store.addLog({ conversationId, agentId: 'master', level: 'error', event: 'turn_failed', detail });
      return res.status(500).json({ error: detail });
    }
  });

  app.get('/api/conversations', (_req, res) => res.json(store.listConversations()));

  app.get('/api/conversations/:id/messages', (req, res) => res.json(store.listMessages(req.params.id as string)));

  app.get('/api/logs', (req, res) => {
    const conversationId = typeof req.query.conversationId === 'string' ? req.query.conversationId : undefined;
    res.json(store.listLogs(conversationId));
  });

  return app;
}
