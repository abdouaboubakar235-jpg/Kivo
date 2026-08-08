import { runAutomation, runCoding, runCollect, runIntegration, runVerify, type AgentContext } from './agents.js';
import type { Store } from './db.js';
import { createLlmClient, extractJson, heuristicRouting } from './llm.js';
import { DOMAINS } from './registry.js';
import type { AgentId, AgentResult, Finding, RoutingDecision, VerificationReport } from './types.js';

const AGENT_IDS: AgentId[] = ['collect', 'verify', 'automation', 'coding', 'integration'];

export interface OrchestrationResult {
  conversationId: string;
  answer: string;
  routing: RoutingDecision;
  results: AgentResult[];
  verification: VerificationReport | null;
  callsUsed: number;
}

function routingSystemPrompt(allowedDomains: string[]): string {
  const domains = (allowedDomains.length ? DOMAINS.filter((d) => allowedDomains.includes(d.id)) : DOMAINS)
    .map((d) => `${d.id}: ${d.name}`)
    .join('\n');
  return [
    'ROUTING. Tu es l\'Agent Maître d\'une plateforme multi-agents pyramidale.',
    'Tu as autorité de décision sur 5 agents : collect (collecte d\'information), verify (vérification),',
    'automation (workflows), coding (code), integration (santé des connecteurs).',
    "L'agent collect pilote 17 sous-agents de domaine :",
    domains,
    '',
    'Réponds UNIQUEMENT avec un objet JSON :',
    '{"agents": ["collect", ...], "domains": ["btp", ...], "reasoning": "...", "plan": ["étape 1", ...]}',
  ].join('\n');
}

/** Runs one user turn through the pyramid and returns the consolidated answer. */
export async function orchestrate(store: Store, conversationId: string, query: string): Promise<OrchestrationResult> {
  const settings = store.getSettings();
  const agents = store.getAgents();
  const connectors = store.getConnectors();
  const llm = createLlmClient(settings);

  let callsUsed = 0;
  const log = (agentId: AgentId | 'system', event: string, detail: string, level: 'info' | 'warn' | 'error' = 'info') => {
    store.addLog({ conversationId, agentId, level, event, detail });
  };
  const ctx: AgentContext = {
    query,
    llm,
    settings,
    connectors,
    spendCall: () => {
      if (callsUsed >= settings.apiCallBudget) return false;
      callsUsed += 1;
      return true;
    },
    log,
  };

  store.addMessage({ conversationId, role: 'user', content: query });
  log('master', 'turn_start', `Requête reçue (provider=${llm.provider}, budget=${settings.apiCallBudget})`);

  const history = store
    .listMessages(conversationId, 12)
    .map((m) => ({ role: m.role, content: m.content }) as const);

  let routing: RoutingDecision;
  if (ctx.spendCall()) {
    const raw = await llm.complete(routingSystemPrompt(settings.allowedDomains), [...history]);
    const parsed = extractJson<RoutingDecision>(raw);
    routing = parsed ?? (heuristicRouting(query) as RoutingDecision);
    if (!parsed) log('master', 'routing_fallback', 'Réponse LLM non parsable, heuristique utilisée', 'warn');
  } else {
    routing = heuristicRouting(query) as RoutingDecision;
    log('master', 'budget_exhausted', 'Routage heuristique (budget épuisé)', 'warn');
  }

  const disabled = new Set(agents.filter((a) => !a.enabled).map((a) => a.id));
  routing.agents = routing.agents.filter((a): a is AgentId => AGENT_IDS.includes(a as AgentId) && !disabled.has(a as AgentId));
  const allowed = settings.allowedDomains;
  routing.domains = routing.domains.filter((d) => DOMAINS.some((x) => x.id === d) && (allowed.length === 0 || allowed.includes(d)));
  if (settings.requireVerification && !routing.agents.includes('verify') && !disabled.has('verify')) {
    routing.agents.push('verify');
  }
  log('master', 'routing_decision', `agents=[${routing.agents.join(', ')}] domaines=[${routing.domains.join(', ')}] — ${routing.reasoning}`);

  const results: AgentResult[] = [];
  let findings: Finding[] = [];
  let verification: VerificationReport | null = null;

  const agentById = new Map(agents.map((a) => [a.id, a]));

  if (routing.agents.includes('collect')) {
    const agent = agentById.get('collect');
    if (agent) {
      findings = await runCollect(ctx, agent, routing.domains);
      results.push({
        agentId: 'collect',
        output: findings.map((f) => `**${f.subAgentName}** — ${f.summary}\n_source : ${f.source} (confiance ${f.confidence})_`).join('\n\n'),
        findings,
      });
    }
  }
  if (routing.agents.includes('automation')) {
    results.push({ agentId: 'automation', output: await runAutomation(ctx) });
  }
  if (routing.agents.includes('coding')) {
    results.push({ agentId: 'coding', output: await runCoding(ctx) });
  }
  if (routing.agents.includes('integration')) {
    results.push({ agentId: 'integration', output: runIntegration(ctx) });
  }
  if (routing.agents.includes('verify')) {
    const agent = agentById.get('verify');
    if (agent) {
      verification = await runVerify(ctx, agent, findings);
      results.push({ agentId: 'verify', output: `Verdict : ${verification.verdict} (confiance ${verification.confidence.toFixed(2)})`, verification });
    }
  }

  let answer: string;
  if (ctx.spendCall()) {
    const material = results.map((r) => `### ${r.agentId}\n${r.output}`).join('\n\n');
    answer = (
      await llm.complete(
        "Tu es l'Agent Maître. Consolide les contributions des agents en une réponse claire en français, avec les sources et le niveau de confiance. N'invente rien.",
        [...history, { role: 'user', content: `Question: ${query}\n\nContributions:\n${material}` }],
      )
    ).trim();
  } else {
    answer = results.map((r) => r.output).join('\n\n');
    log('master', 'budget_exhausted', 'Consolidation brute (budget épuisé)', 'warn');
  }

  if (verification && verification.confidence < settings.minVerificationLevel) {
    answer += `\n\n⚠️ Niveau de vérification ${verification.confidence.toFixed(2)} inférieur au minimum requis (${settings.minVerificationLevel}). Verdict : ${verification.verdict}.`;
  }

  store.addMessage({ conversationId, role: 'assistant', content: answer });
  log('master', 'turn_end', `${results.length} agent(s) sollicité(s), ${callsUsed} appel(s) consommé(s)`);

  return { conversationId, answer, routing, results, verification, callsUsed };
}
