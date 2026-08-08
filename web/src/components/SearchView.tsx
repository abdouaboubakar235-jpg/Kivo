import { useState } from 'react';
import { api } from '../api';
import type { AskResponse, LogEntry } from '../types';
import { Badge, Button, Card } from './ui';

export default function SearchView({ onActivity }: { onActivity: () => void }) {
  const [query, setQuery] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [turns, setTurns] = useState<{ query: string; response: AskResponse }[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q || loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.ask(q, conversationId);
      setConversationId(response.conversationId);
      setTurns((prev) => [{ query: q, response }, ...prev]);
      setLogs(await api.logs(response.conversationId));
      setQuery('');
      onActivity();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <form onSubmit={submit} className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Posez votre question à l'Agent Maître…"
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none focus:border-indigo-500"
          />
          <Button type="submit" disabled={loading}>
            {loading ? 'Orchestration…' : 'Envoyer'}
          </Button>
          {conversationId && (
            <Button
              variant="ghost"
              onClick={() => {
                setConversationId(undefined);
                setTurns([]);
                setLogs([]);
              }}
            >
              Nouvelle conversation
            </Button>
          )}
        </form>
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      </Card>

      {turns.map((turn, i) => (
        <Card key={i} title={turn.query}>
          <div className="mb-3 flex flex-wrap gap-2">
            {turn.response.routing.agents.map((a) => (
              <Badge key={a} value={a} />
            ))}
            {turn.response.routing.domains.map((d) => (
              <span key={d} className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-xs text-indigo-200">
                {d}
              </span>
            ))}
            {turn.response.verification && <Badge value={turn.response.verification.verdict} />}
            <span className="text-xs text-slate-500">{turn.response.callsUsed} appel(s)</span>
          </div>
          <p className="whitespace-pre-wrap text-slate-100">{turn.response.answer}</p>

          <details className="mt-3 text-sm text-slate-400">
            <summary className="cursor-pointer">Détail des agents & raisonnement du routage</summary>
            <p className="mt-2 italic">{turn.response.routing.reasoning}</p>
            <ol className="ml-5 list-decimal">
              {turn.response.routing.plan.map((s, j) => (
                <li key={j}>{s}</li>
              ))}
            </ol>
            {turn.response.results.map((r) => (
              <div key={r.agentId} className="mt-3 rounded-lg border border-slate-800 p-3">
                <div className="mb-1 font-semibold text-slate-200">{r.agentId}</div>
                <p className="whitespace-pre-wrap">{r.output}</p>
              </div>
            ))}
          </details>
        </Card>
      ))}

      {logs.length > 0 && (
        <Card title="Traçabilité de la conversation">
          <ul className="max-h-64 space-y-1 overflow-auto font-mono text-xs text-slate-400">
            {logs.map((l) => (
              <li key={l.id}>
                <span className="text-slate-600">{new Date(l.ts).toLocaleTimeString()}</span> [{l.agentId}] {l.event} — {l.detail}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
