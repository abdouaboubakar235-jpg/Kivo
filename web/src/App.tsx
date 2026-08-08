import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import Dashboard from './components/Dashboard';
import LogsView from './components/LogsView';
import SearchView from './components/SearchView';
import SettingsView from './components/SettingsView';
import type { Agent, Connector, LogEntry, Settings } from './types';

type Tab = 'search' | 'dashboard' | 'settings' | 'logs';

const TABS: { id: Tab; label: string }[] = [
  { id: 'search', label: 'Recherche' },
  { id: 'dashboard', label: 'Tableau de bord' },
  { id: 'settings', label: 'Paramètres' },
  { id: 'logs', label: 'Logs' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('search');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [domains, setDomains] = useState<{ id: string; name: string }[]>([]);
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [a, c, s, l] = await Promise.all([api.agents(), api.connectors(), api.settings(), api.logs()]);
      setAgents(a.agents);
      setDomains(a.domains);
      setConnectors(c);
      setSettings(s);
      setLogs(l);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-800 bg-slate-900/80 px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Plateforme Multi-Agents Pyramidale</h1>
            <p className="text-xs text-slate-500">
              1 Agent Maître · 5 agents spécialisés · {domains.length} sous-agents de domaine
              {settings ? ` · LLM : ${settings.llmProvider}` : ''}
            </p>
          </div>
          <nav className="flex gap-1 rounded-lg border border-slate-800 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-md px-3 py-1.5 text-sm ${tab === t.id ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        {error && <p className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        {tab === 'search' && <SearchView onActivity={refresh} />}
        {tab === 'dashboard' && <Dashboard agents={agents} connectors={connectors} onRefresh={refresh} />}
        {tab === 'settings' && settings && (
          <SettingsView settings={settings} agents={agents} domains={domains} connectors={connectors} onRefresh={refresh} />
        )}
        {tab === 'logs' && <LogsView logs={logs} onRefresh={refresh} />}
      </main>
    </div>
  );
}
