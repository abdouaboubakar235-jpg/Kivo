import { useState } from 'react';
import { api } from '../api';
import type { Agent, Connector, Settings } from '../types';
import { Badge, Button, Card, Toggle } from './ui';

type NewConnector = Pick<Connector, 'id' | 'name' | 'kind' | 'scope' | 'endpoint'>;

const EMPTY_CONNECTOR: NewConnector = { id: '', name: '', kind: 'mcp', scope: '', endpoint: '' };

export default function SettingsView({
  settings,
  agents,
  domains,
  connectors,
  onRefresh,
}: {
  settings: Settings;
  agents: Agent[];
  domains: { id: string; name: string }[];
  connectors: Connector[];
  onRefresh: () => void;
}) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [saved, setSaved] = useState(false);
  const [newConnector, setNewConnector] = useState<NewConnector>(EMPTY_CONNECTOR);
  const [error, setError] = useState<string | null>(null);

  function patch(update: Partial<Settings>) {
    setDraft((d) => ({ ...d, ...update }));
    setSaved(false);
  }

  async function save() {
    try {
      await api.saveSettings(draft);
      setSaved(true);
      setError(null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function toggleDomain(id: string) {
    const set = new Set(draft.allowedDomains);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    patch({ allowedDomains: [...set] });
  }

  async function addConnector() {
    try {
      await api.createConnector(newConnector);
      setNewConnector(EMPTY_CONNECTOR);
      setError(null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="space-y-4">
      <Card title="Contraintes de l'Agent Maître" action={<Button onClick={save}>{saved ? 'Enregistré' : 'Enregistrer'}</Button>}>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm">
            <span className="text-slate-400">Budget d'appels API par requête</span>
            <input
              type="number"
              min={1}
              max={500}
              value={draft.apiCallBudget}
              onChange={(e) => patch({ apiCallBudget: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="text-slate-400">Niveau de vérification minimal ({draft.minVerificationLevel.toFixed(2)})</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={draft.minVerificationLevel}
              onChange={(e) => patch({ minVerificationLevel: Number(e.target.value) })}
              className="mt-3 w-full"
            />
          </label>
          <label className="text-sm">
            <span className="text-slate-400">Fournisseur LLM</span>
            <select
              value={draft.llmProvider}
              onChange={(e) => patch({ llmProvider: e.target.value as Settings['llmProvider'] })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            >
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI (GPT)</option>
              <option value="mock">Mock (sans clé API)</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="text-slate-400">Modèle</span>
            <input
              value={draft.llmModel}
              onChange={(e) => patch({ llmModel: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            />
          </label>
        </div>
        <div className="mt-4">
          <Toggle checked={draft.requireVerification} onChange={(v) => patch({ requireVerification: v })} label="Exiger la vérification (Agent 2) à chaque réponse" />
        </div>
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      </Card>

      <Card title={`Domaines autorisés (${draft.allowedDomains.length || 'tous'})`}>
        <div className="flex flex-wrap gap-2">
          {domains.map((d) => {
            const on = draft.allowedDomains.length === 0 || draft.allowedDomains.includes(d.id);
            return (
              <button
                key={d.id}
                onClick={() => toggleDomain(d.id)}
                className={`rounded-full px-3 py-1 text-xs ${on ? 'bg-indigo-500/30 text-indigo-100' : 'bg-slate-800 text-slate-500'}`}
              >
                {d.name}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500">Aucune sélection = tous les domaines autorisés.</p>
      </Card>

      <Card title="Permissions par agent">
        <div className="space-y-2">
          {agents.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-800 px-3 py-2 text-sm">
              <div>
                <div className="text-slate-200">{a.name}</div>
                <div className="text-xs text-slate-500">{a.permissions.join(', ') || 'aucune'}</div>
              </div>
              <Toggle
                checked={a.enabled}
                onChange={async (v) => {
                  await api.updateAgent(a.id, { enabled: v });
                  onRefresh();
                }}
              />
            </div>
          ))}
        </div>
      </Card>

      <Card title="Bibliothèque de connecteurs MCP/API">
        <div className="mb-3 grid gap-2 md:grid-cols-5">
          <input
            placeholder="id"
            value={newConnector.id}
            onChange={(e) => setNewConnector({ ...newConnector, id: e.target.value })}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            placeholder="nom"
            value={newConnector.name}
            onChange={(e) => setNewConnector({ ...newConnector, name: e.target.value })}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <select
            value={newConnector.kind}
            onChange={(e) => setNewConnector({ ...newConnector, kind: e.target.value as 'mcp' | 'api' })}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="mcp">MCP</option>
            <option value="api">API</option>
          </select>
          <input
            placeholder="portée (domaine ou agent)"
            value={newConnector.scope}
            onChange={(e) => setNewConnector({ ...newConnector, scope: e.target.value })}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            placeholder="endpoint"
            value={newConnector.endpoint}
            onChange={(e) => setNewConnector({ ...newConnector, endpoint: e.target.value })}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
        </div>
        <Button onClick={addConnector} disabled={!newConnector.id || !newConnector.name || !newConnector.scope || !newConnector.endpoint}>
          Ajouter le connecteur
        </Button>

        <div className="mt-4 max-h-96 space-y-1 overflow-auto">
          {connectors.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-800 px-3 py-1.5 text-sm">
              <div>
                <div className="text-slate-200">{c.name}</div>
                <div className="text-xs text-slate-500">
                  {c.kind.toUpperCase()} · {c.scope} · {c.endpoint}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge value={c.health} />
                <Toggle
                  checked={c.enabled}
                  onChange={async (v) => {
                    await api.updateConnector(c.id, { enabled: v });
                    onRefresh();
                  }}
                />
                <Button
                  variant="danger"
                  onClick={async () => {
                    await api.deleteConnector(c.id);
                    onRefresh();
                  }}
                >
                  Suppr.
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
