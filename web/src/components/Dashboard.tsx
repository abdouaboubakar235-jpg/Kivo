import { api } from '../api';
import type { Agent, Connector } from '../types';
import { Badge, Button, Card, Toggle } from './ui';

export default function Dashboard({
  agents,
  connectors,
  onRefresh,
}: {
  agents: Agent[];
  connectors: Connector[];
  onRefresh: () => void;
}) {
  const master = agents.find((a) => a.id === 'master');
  const children = agents.filter((a) => a.id !== 'master');

  async function toggleAgent(agent: Agent, enabled: boolean) {
    await api.updateAgent(agent.id, { enabled });
    onRefresh();
  }

  async function toggleSub(agent: Agent, subId: string, enabled: boolean) {
    await api.updateSubAgent(agent.id, subId, { enabled });
    onRefresh();
  }

  return (
    <div className="space-y-4">
      {master && (
        <Card title="Sommet de la pyramide">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-lg font-semibold">{master.name}</div>
              <p className="text-sm text-slate-400">{master.role}</p>
              <p className="mt-1 text-xs text-slate-500">Permissions : {master.permissions.join(', ')}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge value={master.enabled ? master.status : 'disabled'} />
              <Toggle checked={master.enabled} onChange={(v) => toggleAgent(master, v)} label="Actif" />
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {children.map((agent) => {
          const agentConnectors = connectors.filter(
            (c) => c.scope === agent.id || agent.subAgents.some((s) => s.id === c.scope),
          );
          return (
            <Card
              key={agent.id}
              title={agent.name}
              action={
                <div className="flex items-center gap-2">
                  <Badge value={agent.enabled ? agent.status : 'disabled'} />
                  <Toggle checked={agent.enabled} onChange={(v) => toggleAgent(agent, v)} />
                </div>
              }
            >
              <p className="text-sm text-slate-400">{agent.role}</p>
              <p className="mt-1 text-xs text-slate-500">
                Tâche en cours : {agent.currentTask ?? 'aucune'} · Connecteurs : {agentConnectors.filter((c) => c.health === 'active').length}/
                {agentConnectors.length} actifs
              </p>

              {agent.subAgents.length > 0 && (
                <div className="mt-3 max-h-72 space-y-1 overflow-auto">
                  {agent.subAgents.map((sub) => (
                    <div key={sub.id} className="flex items-center justify-between rounded-lg border border-slate-800 px-3 py-1.5 text-sm">
                      <span className={sub.enabled ? 'text-slate-200' : 'text-slate-500 line-through'}>{sub.name}</span>
                      <Toggle checked={sub.enabled} onChange={(v) => toggleSub(agent, sub.id, v)} />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Card
        title="Santé des connexions (Agent 5)"
        action={
          <Button
            variant="ghost"
            onClick={async () => {
              await api.healthCheck();
              onRefresh();
            }}
          >
            Vérifier
          </Button>
        }
      >
        <div className="grid gap-2 md:grid-cols-2">
          {connectors.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-800 px-3 py-1.5 text-sm">
              <div>
                <div className="text-slate-200">{c.name}</div>
                <div className="text-xs text-slate-500">
                  {c.kind.toUpperCase()} · {c.scope} · quota {c.quotaUsed}/{c.quotaLimit}
                </div>
              </div>
              <Badge value={c.health} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
