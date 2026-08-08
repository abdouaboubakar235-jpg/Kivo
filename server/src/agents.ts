import type { LlmClient } from './llm.js';
import type { Agent, Connector, Finding, Settings, VerificationReport } from './types.js';

export interface AgentContext {
  query: string;
  llm: LlmClient;
  settings: Settings;
  connectors: Connector[];
  spendCall(): boolean;
  log(agentId: Agent['id'], event: string, detail: string, level?: 'info' | 'warn' | 'error'): void;
}

function connectorFor(ctx: AgentContext, scope: string): Connector | undefined {
  return ctx.connectors.find((c) => c.scope === scope && c.enabled && c.health !== 'error');
}

/** Agent 1: collects information through the domain sub-agents. */
export async function runCollect(ctx: AgentContext, agent: Agent, domains: string[]): Promise<Finding[]> {
  const allowed = ctx.settings.allowedDomains;
  const selected = agent.subAgents.filter(
    (s) => s.enabled && domains.includes(s.id) && (allowed.length === 0 || allowed.includes(s.id)),
  );

  const findings: Finding[] = [];
  for (const sub of selected) {
    if (!ctx.spendCall()) {
      ctx.log('collect', 'budget_exhausted', `Budget d'appels épuisé avant ${sub.id}`, 'warn');
      break;
    }
    const connector = connectorFor(ctx, sub.id);
    if (!connector) {
      ctx.log('collect', 'connector_missing', `Aucun connecteur actif pour ${sub.id}`, 'warn');
      continue;
    }
    const summary = await ctx.llm.complete(
      `Tu es le sous-agent de collecte du domaine « ${sub.name} ». Réponds en français, en 3 puces factuelles maximum.`,
      [{ role: 'user', content: ctx.query }],
    );
    findings.push({
      subAgentId: sub.id,
      subAgentName: sub.name,
      summary: summary.trim(),
      source: connector.endpoint,
      confidence: 0.75,
    });
    ctx.log('collect', 'sub_agent_done', `${sub.name} via ${connector.name}`);
  }
  return findings;
}

/** Agent 2: verifies findings with the 3 verification sub-agents. */
export async function runVerify(ctx: AgentContext, agent: Agent, findings: Finding[]): Promise<VerificationReport> {
  const checks: VerificationReport['checks'] = [];
  for (const sub of agent.subAgents.filter((s) => s.enabled)) {
    if (!ctx.spendCall()) {
      ctx.log('verify', 'budget_exhausted', `Budget épuisé avant ${sub.id}`, 'warn');
      break;
    }
    const material = findings.map((f) => `- [${f.subAgentName}] ${f.summary} (source: ${f.source})`).join('\n');
    const answer = await ctx.llm.complete(
      `Tu es le sous-agent « ${sub.name} ». Évalue le matériel fourni et réponds par « OK: <justification> » ou « KO: <justification> ».`,
      [{ role: 'user', content: `Question: ${ctx.query}\n\nMatériel:\n${material || '(aucun)'}` }],
    );
    const passed = !/^\s*ko/i.test(answer) && findings.length > 0;
    checks.push({ subAgentId: sub.id, subAgentName: sub.name, passed, justification: answer.trim() });
    ctx.log('verify', 'check_done', `${sub.name}: ${passed ? 'OK' : 'KO'}`);
  }

  const passedCount = checks.filter((c) => c.passed).length;
  const confidence = checks.length ? passedCount / checks.length : 0;
  const verdict: VerificationReport['verdict'] =
    confidence >= ctx.settings.minVerificationLevel ? 'validated' : confidence > 0 ? 'needs_review' : 'rejected';
  return { verdict, confidence, checks };
}

/** Agent 3: builds an automation workflow plan from the available connectors. */
export async function runAutomation(ctx: AgentContext): Promise<string> {
  const tools = ctx.connectors.filter((c) => c.scope === 'automation' && c.enabled);
  if (!ctx.spendCall()) return "Budget d'appels épuisé : workflow non généré.";
  const answer = await ctx.llm.complete(
    `Tu es l'Agent d'Automatisation. Outils disponibles : ${tools.map((t) => t.name).join(', ') || 'aucun'}. Propose un workflow numéroté, en français.`,
    [{ role: 'user', content: ctx.query }],
  );
  ctx.log('automation', 'workflow_drafted', `${tools.length} outil(s) disponibles`);
  return answer.trim();
}

/** Agent 4: generates code using the coding connectors. */
export async function runCoding(ctx: AgentContext): Promise<string> {
  const tools = ctx.connectors.filter((c) => c.scope === 'coding' && c.enabled);
  if (!ctx.spendCall()) return "Budget d'appels épuisé : code non généré.";
  const answer = await ctx.llm.complete(
    `Tu es l'Agent de Codage. Outils disponibles : ${tools.map((t) => t.name).join(', ') || 'aucun'}. Fournis du code commenté en français avec un court mode d'emploi.`,
    [{ role: 'user', content: ctx.query }],
  );
  ctx.log('coding', 'code_drafted', `${tools.length} outil(s) disponibles`);
  return answer.trim();
}

/** Agent 5: reports on the health of the connector fleet. */
export function runIntegration(ctx: AgentContext): string {
  const active = ctx.connectors.filter((c) => c.enabled && c.health === 'active');
  const failing = ctx.connectors.filter((c) => c.health === 'error');
  ctx.log('integration', 'health_report', `${active.length} actifs, ${failing.length} en erreur`);
  const lines = [
    `Connecteurs actifs : ${active.length}/${ctx.connectors.length}.`,
    failing.length ? `En erreur : ${failing.map((c) => `${c.name} (${c.lastError ?? 'inconnu'})`).join(', ')}.` : 'Aucune connexion en erreur.',
  ];
  const saturated = ctx.connectors.filter((c) => c.quotaLimit > 0 && c.quotaUsed >= c.quotaLimit);
  if (saturated.length) lines.push(`Quota atteint : ${saturated.map((c) => c.name).join(', ')}.`);
  return lines.join('\n');
}
