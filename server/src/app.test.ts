import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createStore, type Store } from './db.js';
import { heuristicRouting } from './llm.js';

let store: Store;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  store = createStore(':memory:');
  app = createApp(store);
});

afterEach(() => store.close());

describe('registry', () => {
  it('exposes 6 agents with 17 and 3 sub-agents', async () => {
    const res = await request(app).get('/api/agents').expect(200);
    expect(res.body.agents).toHaveLength(6);
    expect(res.body.agents.find((a: { id: string }) => a.id === 'collect').subAgents).toHaveLength(17);
    expect(res.body.agents.find((a: { id: string }) => a.id === 'verify').subAgents).toHaveLength(3);
  });
});

describe('routing heuristics', () => {
  it('routes coding questions to the coding agent', () => {
    expect(heuristicRouting('écris une fonction python').agents).toContain('coding');
  });

  it('detects the domain from keywords', () => {
    expect(heuristicRouting('normes de sécurité sur un chantier BTP').domains).toContain('btp');
  });
});

describe('orchestration', () => {
  it('answers, verifies and logs the routing decision', async () => {
    const res = await request(app).post('/api/ask').send({ query: 'normes de sécurité sur un chantier BTP' }).expect(200);
    expect(res.body.answer).toBeTruthy();
    expect(res.body.routing.agents).toContain('collect');
    expect(res.body.verification.checks).toHaveLength(3);

    const logs = await request(app).get(`/api/logs?conversationId=${res.body.conversationId}`).expect(200);
    expect(logs.body.some((l: { event: string }) => l.event === 'routing_decision')).toBe(true);
  });

  it('respects the API call budget', async () => {
    await request(app)
      .put('/api/settings')
      .send({ ...store.getSettings(), apiCallBudget: 2 })
      .expect(200);
    const res = await request(app).post('/api/ask').send({ query: 'question sur le BTP' }).expect(200);
    expect(res.body.callsUsed).toBeLessThanOrEqual(2);
  });

  it('skips disabled agents', async () => {
    await request(app).patch('/api/agents/verify').send({ enabled: false }).expect(200);
    const res = await request(app).post('/api/ask').send({ query: 'question sur le transport' }).expect(200);
    expect(res.body.routing.agents).not.toContain('verify');
    expect(res.body.verification).toBeNull();
  });

  it('restricts collection to the allowed domains', async () => {
    await request(app)
      .put('/api/settings')
      .send({ ...store.getSettings(), allowedDomains: ['sante'] })
      .expect(200);
    const res = await request(app).post('/api/ask').send({ query: 'chantier BTP' }).expect(200);
    expect(res.body.routing.domains).toEqual([]);
  });
});

describe('connectors', () => {
  it('creates, health-checks and deletes a connector', async () => {
    await request(app)
      .post('/api/connectors')
      .send({ id: 'custom', name: 'Custom', kind: 'api', scope: 'sante', endpoint: 'https://x.test' })
      .expect(201);
    const checked = await request(app).post('/api/connectors/health-check').send({}).expect(200);
    expect(checked.body.find((c: { id: string }) => c.id === 'custom').health).toBe('active');
    await request(app).delete('/api/connectors/custom').expect(204);
  });
});
