# Plateforme Multi-Agents Pyramidale

Architecture pyramidale de 6 agents IA : un **Agent Maître** orchestrateur qui pilote 5 agents
spécialisés, eux-mêmes dotés de sous-agents. L'utilisateur ne parle qu'à l'Agent Maître via une
barre de recherche centrale ; un tableau de bord permet de superviser et configurer l'ensemble.

## Architecture

```
                Agent Maître (LLM Claude/GPT)
                          │
   ┌──────────┬───────────┼───────────┬──────────────┐
Collecte   Vérification  Automatisation  Codage   Intégration
(17 sous-  (3 sous-      (n8n/Zapier/    (sandbox, (connecteurs
 agents     agents)       Make)           Git)      MCP/API)
 métier)
```

| Agent | Rôle | Sous-agents |
| --- | --- | --- |
| 0 — Maître | Analyse, décompose, route, agrège, garde la mémoire de conversation | — |
| 1 — Collecte | Recherche et structure l'information | 17 domaines métier |
| 2 — Vérification | Fact-checking, cohérence, conformité | 3 |
| 3 — Automatisation | Workflows multi-étapes | — |
| 4 — Codage | Génération / correction de code | — |
| 5 — Intégration | Connecteurs MCP/API, santé et quotas | — |

## Démarrage

```bash
npm install
cp .env.example .env   # optionnel : ajoutez ANTHROPIC_API_KEY ou OPENAI_API_KEY
npm run dev            # API sur :3001, UI sur :5173
```

Sans clé API, l'application fonctionne en **mode mock** : le routage utilise une heuristique
par mots-clés et les agents renvoient des réponses simulées. Le comportement autonome réel
s'obtient en renseignant une clé et en sélectionnant le fournisseur dans les Paramètres.

## Fonctionnalités

- **Barre de recherche** : point d'entrée unique vers l'Agent Maître, avec le détail du routage,
  les contributions de chaque agent et la traçabilité de la conversation.
- **Tableau de bord** : état des 6 agents, supervision individuelle des 17 + 3 sous-agents,
  santé des connecteurs (actif/inactif/erreur, quotas).
- **Paramètres** : domaines autorisés, budget d'appels API par requête, niveau de vérification
  minimal, activation/désactivation par agent, fournisseur et modèle LLM.
- **Bibliothèque de connecteurs** : ajout/suppression de connecteurs MCP ou API par domaine ou
  par agent, contrôle de santé à la demande.
- **Logs** : historique des décisions de routage et de l'activité de chaque agent.

## Stack

React + Vite + Tailwind (frontend) · Node.js + Express + TypeScript (backend) · SQLite
(better-sqlite3) pour l'historique, les logs et la configuration.

## Commandes

```bash
npm run lint       # ESLint (server + web)
npm run typecheck  # TypeScript
npm test           # tests API/orchestration (vitest)
npm run build      # build de production
```

## Ajouter un connecteur

Les connecteurs sont décrits par `{ id, name, kind: 'mcp'|'api', scope, endpoint }` où `scope`
est un identifiant de domaine (`btp`, `sante`, …) ou d'agent (`automation`, `coding`,
`integration`). Ils s'ajoutent depuis l'onglet Paramètres ou via `POST /api/connectors`, et sont
immédiatement disponibles pour le sous-agent correspondant.

## API principale

| Méthode | Route | Description |
| --- | --- | --- |
| POST | `/api/ask` | Envoie une requête à l'Agent Maître |
| GET | `/api/agents` | Agents, sous-agents et domaines |
| PATCH | `/api/agents/:id` | Active/désactive un agent, modifie ses permissions |
| PATCH | `/api/agents/:id/sub-agents/:subId` | Configure un sous-agent |
| GET/PUT | `/api/settings` | Contraintes globales |
| GET/POST/PATCH/DELETE | `/api/connectors` | Bibliothèque de connecteurs |
| POST | `/api/connectors/health-check` | Contrôle de santé (Agent 5) |
| GET | `/api/logs` | Logs de décision et d'activité |
