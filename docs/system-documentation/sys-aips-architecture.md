# AIPrivateSearch Architecture

**Version**: 22.02

## System Overview

AIPrivateSearch is a local-first AI document search platform. All AI processing runs on-device via Ollama. Documents, embeddings, users, sessions, logs and the model recommender store stay on the machine. A remote MySQL database is optional and used only by the test pages (see [Remote test database](#remote-test-database-optional)). Device licence checks call the custmgr service (`custmgr` in `app.json`).

```
┌─────────────────────────────────────────────────────────┐
│                     Browser Client                       │
│  (Vanilla JS, HTML, CSS — static files)                  │
│                                                          │
│  exact-search.html  │  ai-search.html  │  index.html     │
│  collections.html   │  options.html    │  ...            │
└────────────────────────────┬────────────────────────────┘
                             │ HTTP, loopback only
                             │ frontend: npx serve  127.0.0.1:56305
                             │ API calls: window.API_BASE_URL
                             ▼
┌─────────────────────────────────────────────────────────┐
│              Node.js / Express Backend                   │
│              127.0.0.1:56306                             │
│              (server/s01_server-first-app)               │
│                                                          │
│  /api/search          /api/multi-search                  │
│  /api/documents       /api/models                        │
│  /api/config          /api/auth                          │
│  /api/recommender     /api/search-logs  /api/system-logs │
│  /api/licensing       /api/database (tester only)        │
└──────┬─────────────┬──────────────┬──────────────┬──────┘
       │             │              │              │
       ▼             ▼              ▼              ▼
┌─────────────┐ ┌──────────────┐ ┌────────────┐ ┌──────────────┐
│   Ollama    │ │ Local files  │ │  custmgr   │ │    MySQL     │
│ localhost   │ │ /Users/      │ │ (device    │ │  (optional,  │
│   :11434    │ │ Shared/      │ │  licence   │ │  tester test │
│             │ │ AIPrivate-   │ │  checks)   │ │  pages only) │
│ models from │ │ Search/      │ └────────────┘ └──────────────┘
│ models-     │ └──────────────┘
│ list.json   │
└─────────────┘
```

Ports come from `/Users/Shared/AIPrivateSearch/config/app.json` (`ports.frontend` 56305, `ports.backend` 56306). The backend listens on `127.0.0.1` (`LISTEN_HOST` in `server.mjs`); `start.sh` starts the frontend with `npx serve . -l tcp://127.0.0.1:<port>`. The backend also serves the client directory as static files.

---

## Directory Structure

```
aiprivatesearch/
├── client/c01_client-first-app/    # Frontend
│   ├── shared/
│   │   ├── header.html             # Shared nav (loaded by common.js)
│   │   ├── footer.html             # Shared footer with version number
│   │   ├── common.js               # Shared JS: auth, menu, header/footer load
│   │   ├── license-checker.js
│   │   ├── styles.css              # Global styles
│   │   └── utils/
│   │       ├── apiConfig.js        # Sets window.API_BASE_URL from app.json (load first)
│   │       ├── tierAccessManager.js
│   │       ├── searchManager.js, parameterManager.js
│   │       ├── recommendationManager.js
│   │       └── ...
│   ├── config/                     # JSON config files (template)
│   │   ├── app.json                # App name, ports, locations, token timeout
│   │   ├── tier-access.json        # Role/tier CSS show/hide rules
│   │   ├── models-list.json        # Ollama models by category (search/score/embed)
│   │   └── ...
│   ├── exact-search.html/.js       # Exact methods
│   ├── ai-search.html/.js          # AI methods, Auto mode (query intelligence)
│   ├── multi-mode-search.html/.js
│   ├── search.html/.js             # Classic search page (no Auto/Advanced toggle)
│   ├── collections.html            # Collection list, bulk process/benchmark
│   ├── collections-editor.html     # Per-collection files, Process Source Files, Benchmark
│   ├── search-logs.html            # View Logs: search logs + System Logs (admin)
│   ├── error-log.html
│   ├── user-management.html
│   └── test-*.html, analyze-tests-*.html, transfer-test-results.html  # Tester pages
│
├── server/s01_server-first-app/    # Backend
│   ├── server.mjs                  # Express app entry point
│   ├── routes/
│   │   ├── search.mjs, multiSearch.mjs, documents.mjs, models.mjs
│   │   ├── auth.mjs, subscription.mjs, tierAccess.mjs, config.mjs
│   │   ├── recommender.mjs, searchLogs.mjs, systemLogs.mjs, feedback.mjs
│   │   ├── device-licensing.mjs, breadcrumbs.mjs, sentenceTransformers.mjs
│   │   └── database.mjs, testResults.mjs, members.mjs (empty router)
│   ├── middleware/
│   │   ├── authMiddleware.mjs      # Session auth: requireAuth, requireRole, requireTester
│   │   ├── auth.mjs                # Session-based requireAuth/requireAdminAuth, rateLimit, validateOrigin
│   │   ├── csrf.mjs, errorHandler.mjs, subscriptionMiddleware.mjs
│   └── lib/
│       ├── db.mjs                  # Lazy MySQL pool (null when DB_* missing)
│       ├── auth/                   # userManager, passwordHasher, loginThrottle, testerAccount, subscriptionManager
│       ├── licensing/              # device-license-client, licenseClientProvider, testerLicense
│       ├── search/                 # LineSearch, DocumentIndex, DocumentSearch, SmartSearch,
│       │                           # HybridSearch, AIDirectSearch, AIDocumentChat,
│       │                           # SearchOrchestrator, QueryAnalyzer
│       ├── documents/              # documentProcessor, unifiedEmbeddingService
│       ├── services/               # OllamaService, ScoringService
│       └── utils/                  # appConfig, collectionsUtil, modelConfig, searchSettings,
│                                   # recommenderStore, modelRecommender, errorLogger,
│                                   # searchLogger, queryProcessor, ...
│
├── sources/local-documents/        # Sample collections shipped in the repo (release copy)
├── data/                           # Release copy of users.json (sessions.json is git-ignored)
├── tools/testdb.sh                 # Turn the remote test DB settings on/off
├── start.sh                        # Dev/manual launcher
├── docs/system-documentation/      # Project docs
└── security/                       # ESLint security config, pre-commit checks
```

---

## Runtime Data

Runtime data lives outside the repo, under `/Users/Shared/AIPrivateSearch/`. The server reads it from there, not from the repo.

| Path | Contents |
|------|----------|
| `config/` | JSON config files (`app.json`, `tier-access.json`, `models-list.json`, ...) |
| `sources/local-documents/<collection>/` | Collection files, `collection.json` manifest (includes `searchSettings`), `embeddings.db` |
| `data/users.json`, `data/sessions.json` | Local users and sessions |
| `logs/` | Server, startup, search (`<date>-log.json`), error (`error-log.json`), Ollama and installer logs |
| `recommender/recommender-<PcCode>.json` | Local model recommender store |
| `.env-aips` | Environment settings (optional `DB_*`; `NODE_ENV` has no effect on auth or CSRF); read by `server.mjs` and `lib/db.mjs` |

- Repo `client/c01_client-first-app/config/` is the template. The release process rsyncs the runtime `config/`, `sources/` and `data/` into the repo.
- Embeddings are stored per collection in a SQLite file (`embeddings.db`, accessed through `sql.js`), not in a separate vector database. The embedding model is the `embed` entry in `models-list.json` (currently `nomic-embed-text`).
- Every page except `config-error.html`, `license-activation.html`, `test-app-token.html` and `tier-access-test.html` loads `shared/utils/apiConfig.js` first. It reads `./config/app.json` synchronously and sets `window.API_BASE_URL` to `http://localhost:<ports.backend>`; if that fails it redirects to `config-error.html`.

---

## 7 Search Methods

| Method | Type | Description |
|--------|------|-------------|
| Line Search | Exact | Line-by-line text matching with AND logic, wildcards, deduplication |
| Document Search | Exact | Indexed full-text search with ranking and stemming |
| Document Index Cards | Exact | Structured metadata queries against document index |
| Smart Search | AI | Semantic similarity using the collection's stored embeddings |
| Hybrid Search | AI | Combined keyword + semantic scoring, then an answer generation step (RAG) |
| AI Direct | AI | Direct Ollama model response, no document context |
| AI Document Chat | AI | Ollama response with retrieved document chunks as context |

`SearchOrchestrator` runs the methods. `search()` records a failing method as `{ error }` so a multi-method run can still return the other methods. `searchOne()` throws instead, so single-method requests (`POST /api/search` with a collection, `/api/multi-search/<method>`) return HTTP 500 rather than "no results".

### Query intelligence (Auto mode)
`QueryAnalyzer` classifies a query (fact / analysis / creative), may rewrite it, picks a method and default parameters. It is on by default for `POST /api/search` and is disabled with `useIntelligence: false`. Explicit parameters are never overwritten. The Auto mode UI is on `ai-search.html`; the classic `search.html` no longer has the Auto/Advanced toggle.

---

## Search Settings and Model Recommender

Settings for a collection (topK, temperature, context size, token limit) resolve in this order:

1. Values stored by the last **Benchmark** run for that collection (local recommender store).
2. `searchSettings` computed by **Process Source Files** (`POST /api/documents/collections/:collection/search-settings`, saved in the collection manifest). `lib/utils/searchSettings.mjs` sizes the context window from chunk statistics; it is capped at 16384 and has a 4096 minimum.
3. Client defaults (`searchManager.js`: topK 10, temperature 0.3, context 4096).

The recommender is local and never uses the remote DB:

- Store: `/Users/Shared/AIPrivateSearch/recommender/recommender-<PcCode>.json`, schema version 2.
  - `resource[model|digest|context]`: runs, sum and max resident MB.
  - `scores[collection|model]`: runs, sum/min/max weighted score, plus `contextSize`, `topK`, `temperature`, `tokenLimit` from the last benchmark.
- Writers: interactive multi-search runs of `hybrid-search`, `ai-direct` and `ai-document-chat` (resident memory only, recorded server-side), and the client's `POST /api/recommender/record` (used by the per-collection Benchmark).
- Readers: `GET /api/recommender/models` (best models for a collection; `source` is `collection`, `global` or `none`) and `GET /api/recommender/context` (context advice against measured RAM headroom).

---

## Authentication & Authorization

- Email + password login (`POST /api/auth/login`). Passwords are stored as salted scrypt hashes (`lib/auth/passwordHasher.mjs`); legacy unsalted SHA-256 hashes are upgraded on the next successful login.
- Sessions are stored in `data/sessions.json`. The client sends `Authorization: Bearer <sessionId>`. Lifetime comes from `bearer-token-timeout` (seconds) in `app.json`; a missing or invalid value makes session creation throw. It is an idle timeout: `validateSession` extends a session to a full timeout once less than half remains.
- Login throttle (`lib/auth/loginThrottle.mjs`): 5 failed logins per email in 15 minutes give HTTP 429 until the window passes; in memory.
- Users are stored in `data/users.json`. Tiers: `standard`, `premium`, `professional`. Roles: `admin`, `searcher`.
- Menu visibility is controlled by `tier-access.json` CSS show/hide rules, applied client-side by `tierAccessManager.js`. If the file fails to load, a red banner is shown at the top of the page.
- Server-side session checks cover `/api/auth/*` (except login and `create-and-login-admin`), `/api/subscription/*`, parts of `/api/tier-access`, `/api/system-logs` (admin), `/api/database/*` (tester), and since v22.02 `/api/search`, `/api/models`, `/api/multi-search`, `/api/sentence-transformers`, `/api/recommender`, `/api/search-logs`, `/api/documents` (except the two document GET links), `/api/breadcrumbs` reads, test results, and admin-only `DELETE /api/error-log`, `DELETE /api/breadcrumbs`, `PUT /api/config/:filename`. Open by design: `GET /api/config/*`, `/api/licensing/*`, `/api/device-licensing/*`, `GET /api/tier-access/config`, `POST /api/breadcrumbs/crumb` and `/report`, `/api/csrf-token`, `/api/version`, `/api/system-info`. See `sys-aips-security.md`.
- First admin: `POST /api/auth/create-and-login-admin`, called by license activation. It accepts loopback requests only and requires a valid email, a password of at least 8 characters and a valid `subscriptionTier`. An existing account must authenticate.

### Tester account
Being the tester is decided at login from the email `adm-prem-test@a.com` (`lib/auth/testerAccount.mjs`). That session is treated as `admin` + `premium` + `tester: true`; nothing is stored. Login as this account is refused unless this machine's device licence validates in custmgr for the tester customer (`lib/licensing/testerLicense.mjs`). Status is cached for 5 minutes; a network failure (not a refusal) is excused for 1 hour after the last successful check. There are no `TESTER_*` settings. See `docs/aips-tester-setup.md`.

### Middleware layers

| Middleware | File | Behaviour |
|------------|------|-----------|
| Session auth (`requireAuth`, `requireRole`, `requireTester`) | `authMiddleware.mjs` | Bearer session, role/tier check, tester + licence check |
| Session auth in `auth.mjs` (`requireAuth`, `requireAdminAuth`, `requireAuthWithRateLimit`) | `auth.mjs` | Wraps the Bearer session check; admin variant also needs `userRole` admin. Used by `POST /api/search`, `GET /api/models`, `POST /api/recommender/record`, feedback. No API key, no `NODE_ENV` branch |
| `rateLimit` | `auth.mjs` | In-memory, per IP and route |
| `validateOrigin` | `auth.mjs` | Applied to every `/api` request: allows `http://localhost` / `http://127.0.0.1` on the `app.json` frontend and backend ports; requests without `Origin` pass |
| CSRF | `csrf.mjs` | Applied to every `/api` POST/PUT/PATCH/DELETE (`app.use('/api', validateOrigin, validateCSRFToken)`); `X-CSRF-Token` or body `_csrf`; each token valid 1 hour, max 5000 kept, in memory |

The client wraps `window.fetch` in `shared/utils/apiConfig.js`: calls to `API_BASE_URL/api/` get `Authorization` (when logged in) and `X-CSRF-Token` (state-changing methods), with one retry on a CSRF 403. The client licence checker (`shared/license-checker.js`) returns `{ valid: false, fallback: true, reason: 'Server not responding' }` when the backend does not answer, and does not cache it.

### Known gaps
- `GET /api/documents/:collection/:filename` and `/view` need no session (opened in a new tab); loopback only.
- `POST /api/breadcrumbs/crumb` has no session check (origin + CSRF only).
- CSRF tokens and the login throttle are in memory.
- No MFA or password reset.
- Mitigation: both servers bind to loopback only (since v21.88).

---

## Logs

| Log | Location | Access |
|-----|----------|--------|
| Search log | `logs/<date>-log.json` | `GET /api/search-logs` (View Logs) |
| System logs | any `.log`/`.json`/`.txt` in `logs/` | Admin-only `GET /api/system-logs`, `/api/system-logs/file?name=&lines=&filter=` |
| Central error log | `logs/error-log.json` | `GET`/`DELETE /api/error-log` (Error Log page) |
| Server output | `logs/server.log` (`start.sh`); `app-startup.log` / `startup.log` (installed launches) | System Logs |

System Logs reads only the tail of a file (at most 8 MB, 5000 lines) and masks bearer tokens, passwords, API keys and session IDs. The search-logs database export was removed in v21.65.

---

## Remote test database (optional)

- `lib/db.mjs` creates the MySQL pool lazily. `getPool()` returns `null` when any of `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` is missing, and the server starts normally.
- Only the test pages use it, through `/api/database/save`, `/tests`, `/searches-filter-options` and `/transfer-to-testresults`.
- `/api/database/*` requires a session, a tester session and a passing tester licence check. Without DB settings these endpoints return `Database not configured`.
- `tools/testdb.sh on|off|status` comments/uncomments the five `DB_*` lines in `.env-aips`; restart the app afterwards.

---

## Scoring System

Optional AI-powered response scoring using a second Ollama model:

| Criterion | Weight | Scale |
|-----------|--------|-------|
| Accuracy | 4x | 1-3 |
| Relevance | 3x | 1-3 |
| Organization | 1x | 1-3 |

Weighted percentage = `round((accuracy×4 + relevance×3 + organization×1) / 24 × 100)` (`lib/services/ScoringService.mjs`).

---

## Key Design Decisions

- **Vanilla JS frontend**: no framework, no build step.
- **Loopback only**: frontend and backend bind to `127.0.0.1`; the app is single-machine.
- **Config outside repo**: config changes on deployed machines need no git commit.
- **Ollama local**: `localhost:11434`; the models in use come from `models-list.json`.
- **Local-first data**: users, sessions, embeddings, logs and recommender data are local files. MySQL is optional and test-only.
- **Fail fast on config**: ports, `bearer-token-timeout` and similar settings throw when missing instead of using defaults.

---

## Ports

| Environment | Frontend | Backend |
|-------------|----------|---------|
| Local dev and installed machines | `ports.frontend` (56305) on 127.0.0.1 | `ports.backend` (56306) on 127.0.0.1 |

Ports come from `app.json`. An explicit `PORT` environment variable overrides the backend port.
