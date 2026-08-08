import type { Settings } from './types.js';

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmClient {
  provider: Settings['llmProvider'];
  model: string;
  complete(system: string, messages: LlmMessage[]): Promise<string>;
}

class MockClient implements LlmClient {
  provider = 'mock' as const;
  constructor(public model: string) {}

  async complete(system: string, messages: LlmMessage[]): Promise<string> {
    const last = messages[messages.length - 1]?.content ?? '';
    if (system.includes('ROUTING')) {
      return JSON.stringify(heuristicRouting(last));
    }
    return `Synthèse (mode mock, aucune clé LLM configurée) pour : « ${last} ».`;
  }
}

/**
 * Keyword routing used by the mock provider and as a fallback when the LLM
 * response cannot be parsed.
 */
export function heuristicRouting(query: string): { agents: string[]; domains: string[]; reasoning: string; plan: string[] } {
  const q = query.toLowerCase();
  const agents = new Set<string>(['collect']);
  if (/(code|coder|script|bug|fonction|programme|api rest|typescript|python)/.test(q)) agents.add('coding');
  if (/(automatis|workflow|n8n|zapier|make|pipeline|déclench)/.test(q)) agents.add('automation');
  if (/(intégr|connecteur|mcp|authentif|quota|webhook)/.test(q)) agents.add('integration');

  const domainKeywords: Record<string, RegExp> = {
    agriculture: /(agricultur|élevage|ferme|culture de|récolte)/,
    architecture: /(architect|norme|plan de bâtiment|urbanis)/,
    artisanat: /(artisan|audiovisuel|spectacle|cinéma)/,
    automobile: /(automobile|voiture|véhicule|moteur)/,
    btp: /(btp|chantier|travaux publics|construction|maçon)/,
    commerce: /(commerce|distribution|vente|retail|magasin)/,
    communication: /(communication|marketing|publicit|seo|réseaux sociaux)/,
    culture: /(culture|patrimoine|musée)/,
    defense: /(défense|sécurité|police|militaire)/,
    droit: /(droit|juridique|justice|loi|contrat|rgpd)/,
    education: /(éducation|formation|enseign|école|université)/,
    hotellerie: /(hôtel|restaurant|tourisme|loisir)/,
    industrie: /(industrie|usine|production|manufactur)/,
    maintenance: /(maintenance|installation|réparation|dépannage)/,
    sante: /(santé|médical|patient|hôpital|soins)/,
    services: /(service à la personne|collectivité|aide à domicile|social)/,
    transport: /(transport|logistique|livraison|fret|supply)/,
  };
  const domains = Object.entries(domainKeywords)
    .filter(([, re]) => re.test(q))
    .map(([id]) => id);

  return {
    agents: [...agents],
    domains: domains.length ? domains : ['commerce'],
    reasoning: 'Routage heuristique par mots-clés (pas de LLM disponible).',
    plan: ['Collecter les informations', 'Vérifier la fiabilité', 'Consolider la réponse'],
  };
}

class AnthropicClient implements LlmClient {
  provider = 'anthropic' as const;
  constructor(
    public model: string,
    private apiKey: string,
  ) {}

  async complete(system: string, messages: LlmMessage[]): Promise<string> {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model: this.model, max_tokens: 2000, system, messages }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { content: { type: string; text?: string }[] };
    return data.content
      .filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('\n');
  }
}

class OpenAiClient implements LlmClient {
  provider = 'openai' as const;
  constructor(
    public model: string,
    private apiKey: string,
  ) {}

  async complete(system: string, messages: LlmMessage[]): Promise<string> {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, messages: [{ role: 'system', content: system }, ...messages] }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { choices: { message: { content: string | null } }[] };
    return data.choices[0]?.message.content ?? '';
  }
}

/**
 * Builds the LLM client for the configured provider, falling back to the mock
 * provider when the matching API key is absent.
 */
export function createLlmClient(settings: Settings, env: NodeJS.ProcessEnv = process.env): LlmClient {
  if (settings.llmProvider === 'anthropic' && env.ANTHROPIC_API_KEY) {
    return new AnthropicClient(settings.llmModel, env.ANTHROPIC_API_KEY);
  }
  if (settings.llmProvider === 'openai' && env.OPENAI_API_KEY) {
    return new OpenAiClient(settings.llmModel, env.OPENAI_API_KEY);
  }
  return new MockClient(settings.llmModel);
}

/** Extracts the first JSON object from a model response. */
export function extractJson<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced?.[1] ?? text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
