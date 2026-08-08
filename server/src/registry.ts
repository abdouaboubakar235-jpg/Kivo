import type { Agent, Connector, Settings, SubAgent } from './types.js';

/** The 17 business domains piloted by Agent 1. */
export const DOMAINS: { id: string; name: string }[] = [
  { id: 'agriculture', name: 'Agriculture et élevage' },
  { id: 'architecture', name: 'Architecture, études et normes' },
  { id: 'artisanat', name: "Artisanat d'art, audiovisuel et spectacle" },
  { id: 'automobile', name: 'Automobile' },
  { id: 'btp', name: 'Bâtiment et travaux publics (BTP)' },
  { id: 'commerce', name: 'Commerce et distribution' },
  { id: 'communication', name: 'Communication et marketing' },
  { id: 'culture', name: 'Culture et patrimoine' },
  { id: 'defense', name: 'Défense, sécurité et police' },
  { id: 'droit', name: 'Droit et justice' },
  { id: 'education', name: 'Éducation, formation et enseignement' },
  { id: 'hotellerie', name: 'Hôtellerie, restauration, tourisme et loisirs' },
  { id: 'industrie', name: 'Industrie' },
  { id: 'maintenance', name: 'Installation et maintenance' },
  { id: 'sante', name: 'Santé et paramédical' },
  { id: 'services', name: 'Services à la personne et à la collectivité' },
  { id: 'transport', name: 'Transport et logistique' },
];

/** The 3 verification sub-agents piloted by Agent 2. */
export const VERIFIERS: { id: string; name: string }[] = [
  { id: 'sources', name: 'Vérification des sources / fact-checking' },
  { id: 'coherence', name: 'Cohérence logique et croisement de données' },
  { id: 'conformite', name: 'Conformité (légale, normes, actualité)' },
];

function sub(id: string, name: string, parentId: SubAgent['parentId']): SubAgent {
  return { id, name, parentId, enabled: true, connectorIds: [`${id}-default`] };
}

export function defaultAgents(): Agent[] {
  return [
    {
      id: 'master',
      name: 'Agent Maître (Orchestrateur)',
      role: "Point de contact unique de l'utilisateur : analyse, décompose, route et agrège.",
      enabled: true,
      status: 'idle',
      currentTask: null,
      permissions: ['route', 'aggregate', 'memory', 'llm'],
      subAgents: [],
    },
    {
      id: 'collect',
      name: "Agent de Collecte d'Information",
      role: 'Recherche, collecte et structure les informations par domaine métier.',
      enabled: true,
      status: 'idle',
      currentTask: null,
      permissions: ['search', 'read_connectors'],
      subAgents: DOMAINS.map((d) => sub(d.id, d.name, 'collect')),
    },
    {
      id: 'verify',
      name: 'Agent de Vérification',
      role: 'Contrôle la fiabilité et exactitude des informations produites.',
      enabled: true,
      status: 'idle',
      currentTask: null,
      permissions: ['fact_check', 'read_connectors'],
      subAgents: VERIFIERS.map((v) => sub(v.id, v.name, 'verify')),
    },
    {
      id: 'automation',
      name: "Agent d'Automatisation (Workflow)",
      role: 'Construit et exécute des workflows automatisés (n8n, Zapier, Make…).',
      enabled: true,
      status: 'idle',
      currentTask: null,
      permissions: ['run_workflow', 'read_connectors'],
      subAgents: [],
    },
    {
      id: 'coding',
      name: 'Agent de Codage',
      role: 'Génère, corrige et exécute du code.',
      enabled: true,
      status: 'idle',
      currentTask: null,
      permissions: ['generate_code', 'run_sandbox', 'read_connectors'],
      subAgents: [],
    },
    {
      id: 'integration',
      name: "Agent d'Intégration",
      role: 'Gère les connecteurs MCP/API transverses et supervise leur santé.',
      enabled: true,
      status: 'idle',
      currentTask: null,
      permissions: ['manage_connectors', 'auth'],
      subAgents: [],
    },
  ];
}

export function defaultConnectors(): Connector[] {
  const now = new Date().toISOString();
  const base = (id: string, name: string, kind: Connector['kind'], scope: string, endpoint: string): Connector => ({
    id,
    name,
    kind,
    scope,
    endpoint,
    enabled: true,
    health: 'active',
    quotaLimit: 1000,
    quotaUsed: 0,
    lastError: null,
    lastCheckedAt: now,
  });

  return [
    ...DOMAINS.map((d) =>
      base(`${d.id}-default`, `Connecteur ${d.name}`, 'mcp', d.id, `mcp://domain/${d.id}`),
    ),
    ...VERIFIERS.map((v) =>
      base(`${v.id}-default`, `Connecteur ${v.name}`, 'api', v.id, `https://api.local/verify/${v.id}`),
    ),
    base('n8n', 'n8n', 'api', 'automation', 'https://api.local/n8n'),
    base('zapier', 'Zapier', 'api', 'automation', 'https://api.local/zapier'),
    base('make', 'Make', 'api', 'automation', 'https://api.local/make'),
    base('code-sandbox', "Sandbox d'exécution", 'mcp', 'coding', 'mcp://sandbox'),
    base('git', 'Dépôt Git', 'api', 'coding', 'https://api.local/git'),
    base('llm-gateway', 'Passerelle LLM', 'api', 'integration', 'https://api.local/llm'),
  ];
}

export const DEFAULT_SETTINGS: Settings = {
  allowedDomains: [],
  apiCallBudget: 25,
  minVerificationLevel: 0.6,
  requireVerification: true,
  llmProvider: 'mock',
  llmModel: 'claude-sonnet-4-20250514',
};
