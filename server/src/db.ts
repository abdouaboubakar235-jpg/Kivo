import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DEFAULT_SETTINGS, defaultAgents, defaultConnectors } from './registry.js';
import type { Agent, Connector, LogEntry, Message, Settings } from './types.js';

export interface Store {
  getAgents(): Agent[];
  saveAgents(agents: Agent[]): void;
  getConnectors(): Connector[];
  saveConnectors(connectors: Connector[]): void;
  getSettings(): Settings;
  saveSettings(settings: Settings): void;
  addLog(entry: Omit<LogEntry, 'id' | 'ts'>): LogEntry;
  listLogs(conversationId?: string, limit?: number): LogEntry[];
  addMessage(msg: Omit<Message, 'id' | 'ts'>): Message;
  listMessages(conversationId: string, limit?: number): Message[];
  listConversations(): { conversationId: string; lastTs: string; preview: string }[];
  close(): void;
}

interface DocRow {
  value: string;
}

export function createStore(file = 'data/pyramid.db'): Store {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS docs (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversationId TEXT NOT NULL,
      ts TEXT NOT NULL,
      agentId TEXT NOT NULL,
      level TEXT NOT NULL,
      event TEXT NOT NULL,
      detail TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversationId TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      ts TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_logs_conv ON logs(conversationId);
    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversationId);
  `);

  const readDoc = db.prepare<[string], DocRow>('SELECT value FROM docs WHERE key = ?');
  const writeDoc = db.prepare('INSERT INTO docs (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');

  function get<T>(key: string, fallback: T): T {
    const row = readDoc.get(key);
    if (!row) {
      writeDoc.run(key, JSON.stringify(fallback));
      return fallback;
    }
    return JSON.parse(row.value) as T;
  }

  function set<T>(key: string, value: T): void {
    writeDoc.run(key, JSON.stringify(value));
  }

  const insertLog = db.prepare(
    'INSERT INTO logs (conversationId, ts, agentId, level, event, detail) VALUES (@conversationId, @ts, @agentId, @level, @event, @detail)',
  );
  const insertMessage = db.prepare(
    'INSERT INTO messages (conversationId, role, content, ts) VALUES (@conversationId, @role, @content, @ts)',
  );

  return {
    getAgents: () => get<Agent[]>('agents', defaultAgents()),
    saveAgents: (agents) => set('agents', agents),
    getConnectors: () => get<Connector[]>('connectors', defaultConnectors()),
    saveConnectors: (connectors) => set('connectors', connectors),
    getSettings: () => ({ ...DEFAULT_SETTINGS, ...get<Settings>('settings', DEFAULT_SETTINGS) }),
    saveSettings: (settings) => set('settings', settings),

    addLog(entry) {
      const full = { ...entry, ts: new Date().toISOString() };
      const info = insertLog.run(full);
      return { ...full, id: Number(info.lastInsertRowid) };
    },

    listLogs(conversationId, limit = 200) {
      if (conversationId) {
        return db
          .prepare<[string, number], LogEntry>('SELECT * FROM logs WHERE conversationId = ? ORDER BY id DESC LIMIT ?')
          .all(conversationId, limit);
      }
      return db.prepare<[number], LogEntry>('SELECT * FROM logs ORDER BY id DESC LIMIT ?').all(limit);
    },

    addMessage(msg) {
      const full = { ...msg, ts: new Date().toISOString() };
      const info = insertMessage.run(full);
      return { ...full, id: Number(info.lastInsertRowid) };
    },

    listMessages(conversationId, limit = 50) {
      const rows = db
        .prepare<[string, number], Message>('SELECT * FROM messages WHERE conversationId = ? ORDER BY id DESC LIMIT ?')
        .all(conversationId, limit);
      return rows.reverse();
    },

    listConversations() {
      return db
        .prepare<[], { conversationId: string; lastTs: string; preview: string }>(
          `SELECT conversationId, MAX(ts) AS lastTs,
                  (SELECT content FROM messages m2 WHERE m2.conversationId = m1.conversationId ORDER BY id ASC LIMIT 1) AS preview
           FROM messages m1 GROUP BY conversationId ORDER BY lastTs DESC LIMIT 50`,
        )
        .all();
    },

    close: () => db.close(),
  };
}
