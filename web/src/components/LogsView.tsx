import type { LogEntry } from '../types';
import { Button, Card } from './ui';

const LEVEL_COLORS: Record<LogEntry['level'], string> = {
  info: 'text-slate-400',
  warn: 'text-amber-300',
  error: 'text-red-400',
};

export default function LogsView({ logs, onRefresh }: { logs: LogEntry[]; onRefresh: () => void }) {
  return (
    <Card title="Logs d'activité et de décision" action={<Button variant="ghost" onClick={onRefresh}>Rafraîchir</Button>}>
      {logs.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun log pour le moment.</p>
      ) : (
        <table className="w-full text-left font-mono text-xs">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1">Heure</th>
              <th>Agent</th>
              <th>Événement</th>
              <th>Détail</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-t border-slate-800">
                <td className="py-1 text-slate-500">{new Date(l.ts).toLocaleString()}</td>
                <td className="text-indigo-300">{l.agentId}</td>
                <td className={LEVEL_COLORS[l.level]}>{l.event}</td>
                <td className="text-slate-300">{l.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}
