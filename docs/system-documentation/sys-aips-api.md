# AIPrivateSearch API Reference

**Base URL**: `http://localhost:<backend-port>` (the server listens on `127.0.0.1` only; there is no remote access)

> The backend port is read from `app.json` (`ports.backend`); the shipped default is 56306. The browser gets the base URL from `window.API_BASE_URL`, set by `shared/utils/apiConfig.js`.

## Authentication model

Authentication differs by route group. The table lists what the code enforces.

| Routes | Enforcement |
|--------|-------------|
| `/api/auth/*` | Login and `create-and-login-admin` are open; the rest need a session (`Authorization: Bearer <sessionId>`) |
| `/api/subscription/*`, `/api/tier-access/check-access`, `/api/tier-access/access-matrix` | Session |
| `/api/system-logs/*` | Session + `admin` role |
| `/api/database/*` | Session + tester session + tester licence check (+ CSRF) |
| `POST /api/search`, `GET /api/models`, `POST /api/recommender/record`, `/api/search-feedback/*` | API key (`x-api-key` header vs `API_KEY`) |
| `/api/search`, `/api/models`, `/api/database`, `/api/recommender` | CSRF token (`x-csrf-token`) on non-GET methods; token from `GET /api/csrf-token` |
| `/api/documents`, `/api/config`, `/api/multi-search`, `/api/search-logs`, `/api/error-log`, `/api/licensing`, `/api/recommender` (GET) | No session or API-key check |

**Known gap:** when `NODE_ENV=development` (the value the installer writes to `.env-aips`), the API-key check and all CSRF failure paths pass. The browser client sends no API key, so the API-key routes rely on this. Access is limited by the loopback-only listener.

Sessions expire after `bearer-token-timeout` seconds (`app.json`). A `401` from a session route means the session is missing or expired.

---

## Authentication

### POST `/api/auth/login`
```json
// Request
{ "email": "user@example.com", "password": "..." }

// Response
{ "success": true, "sessionId": "...", "user": { "id": "...", "email": "...", "userRole": "admin", "subscriptionTier": "premium" } }
```
Errors: `400` missing email/password, `401` invalid credentials, `403` tester account on a machine not licensed to the tester customer. The tester account (`adm-prem-test@a.com`) returns `userRole: "admin"`, `subscriptionTier: "premium"`, `tester: true`.

### POST `/api/auth/logout`
End the session (session required).

### GET `/api/auth/me`
Returns `{ user }` for the current session.

### GET `/api/auth/users`
Admin only. Users with the same subscription tier as the caller.

### POST `/api/auth/register`
Admin only. Body: `{ email, password, userRole? }` (`admin` or `searcher`, default `searcher`). The new user gets the admin's subscription tier.

### PUT `/api/auth/users/:userId`
Admin: may change `userRole`, `isActive`, `email`, `password`. Any user: own `email` and `password`.

### DELETE `/api/auth/users/:userId`
Admin only.

### POST `/api/auth/create-and-login-admin`
Used once by license activation. Loopback requests only (`403` otherwise).
```json
{ "email": "admin@example.com", "password": "at least 8 characters", "subscriptionTier": "standard | premium | professional" }
```
`400` for an invalid email, a password shorter than 8, or an invalid tier. If the email already exists, the password must match (`401` otherwise). Returns `{ success, user, sessionId }`.

---

## Search

### POST `/api/search`
Primary search with optional AI scoring.

```json
// Request
{
  "query": "string",
  "model": "gemma4:12b",
  "sourceType": "local-documents | local-model",
  "collection": "collection-name",
  "searchType": "auto | line-search | document-search | document-index | smart-search | hybrid-search | ai-direct | ai-document-chat",
  "score": false,
  "scoreModel": "gemma4:12b",
  "temperature": 0.7,
  "context": 4096,
  "tokenLimit": 2048,
  "topK": 10,
  "systemPrompt": "...",
  "showChunks": false,
  "testCode": "optional",
  "useIntelligence": true
}

// Response
{
  "response": "...",
  "query": "...",
  "sourceType": "...",
  "collection": "...",
  "searchType": "...",
  "createdAt": "ISO timestamp",
  "scores": {
    "accuracy": 1-3,
    "relevance": 1-3,
    "organization": 1-3,
    "total": "weighted %"
  },
  "metrics": {
    "search": { "model": "...", "total_duration": 0, "eval_count": 0, "resident_mb": 0, "loaded_context": 0, "model_digest": "..." },
    "scoring": { "model": "...", "total_duration": 0, "eval_count": 0 }
  },
  "chunks": [],
  "feedbackToken": "...",
  "queryMetadata": {
    "originalQuery": "...",
    "wasImproved": false,
    "detectedType": "fact | analysis | creative | null",
    "autoSelectedMethod": false,
    "testMode": false,
    "intelligenceUsed": true,
    "improvementReason": "...",
    "configReasoning": "..."
  }
}
```
`chunks`, `feedbackToken`, `searchLog` and `fullPrompt` appear only for methods that produce them. The response also carries system info fields (PC code, hardware).

**Behaviour**
- `400` if `query` is missing.
- A single search method that fails returns HTTP `500` (`{ error: "Internal server error", message }`), not an empty result. A method that runs but finds nothing returns `200` with the response text `No relevant documents found using the selected search method.`
- A scoring failure is logged and the response is returned without `scores`.

**Query Intelligence Layer** — when `searchType` is `"auto"` (or omitted), the server analyzes the query, may improve it, and auto-selects a search method and parameters.

- `searchType: "auto"` requests automatic method selection.
- `useIntelligence` (boolean, default `true`) is the only way to disable analysis/improvement/auto-selection.
- `testCode` present means test mode: flagged in `queryMetadata.testMode`, but the intelligence layer still runs. Any `searchType`, `temperature`, `topK`, `context` and `systemPrompt` supplied by the test are kept; auto-selection and auto-configuration fill in only missing values. Send `useIntelligence: false` to run a test with the layer off.
- If the layer itself fails, the request fails with `500` (no silent fallback).

**Rate limit**: 30 requests / 60s. **Auth**: API key + CSRF (see above).

---

### POST `/api/search/analyze-query`
Analyze a query without running a search. Used by the Auto mode UI and `test-query-intelligence.html`.

```json
// Request
{ "query": "clients with POA" }

// Response
{
  "original": "clients with POA",
  "analysis": {
    "type": "fact | analysis | creative",
    "quality": "good | needs-improvement",
    "improved_query": "...",
    "reasoning": "..."
  },
  "improved": { "original": "...", "enhanced": "...", "wasImproved": true, "reasoning": "..." },
  "recommendedMethod": "hybrid-search",
  "recommendedParams": { "temperature": 0.1, "topK": 10, "context": 4096, "systemPrompt": "..." }
}
```
Returns `400` if `query` is missing, `500` if analysis fails. (Values shown are examples.)

### POST `/api/search/line-search`
Body `{ query, options }`. Runs Line Search through the orchestrator; `500` on failure.

---

## Multi-Search

### POST `/api/multi-search/multi-method`
Run several methods in one request. Each method runs in turn; a failing method is reported as `{ error, results: [] }` for that method while the others still return.
```json
// Request
{ "query": "string", "methods": ["line-search", "smart-search"], "options": {} }

// Response
{ "success": true, "query": "...", "methods": [...], "results": { "line-search": {...}, "smart-search": {...} }, "timing": { "line-search": 12, "smart-search": 1100 } }
```
`timing` values are milliseconds. `400` if `query` is not a string; `500` on error.

### Individual method endpoints
All accept `{ query, options }` and return that method's result. **A failure in the method returns HTTP 500 `{ error }`.** `options` carries `collection`, `model`, `temperature`, `contextSize`, `tokenLimit`, `topK`, and so on.

| Endpoint | Method |
|----------|--------|
| POST `/api/multi-search/line-search` | Line-by-line exact match |
| POST `/api/multi-search/document-search` | Indexed full-text |
| POST `/api/multi-search/document-index` | Metadata/index cards |
| POST `/api/multi-search/smart-search` | Semantic embeddings |
| POST `/api/multi-search/hybrid-search` | Keyword + semantic, with answer generation |
| POST `/api/multi-search/ai-direct` | Direct Ollama response |
| POST `/api/multi-search/ai-document-chat` | Ollama + document context |

`hybrid-search`, `ai-direct` and `ai-document-chat` also record the answering model's resident memory in the local recommender store (best effort).

### GET `/api/multi-search/methods`
Available search methods and descriptions.

### GET `/api/multi-search/collections`
Available document collections.

---

## Documents

### Collections
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/documents/collections` | List collections |
| POST | `/api/documents/collections/create` | Create collection — body: `{ name }` |
| GET | `/api/documents/collections/:collection/files` | List files; response includes `searchSettings` from the manifest |
| POST | `/api/documents/collections/:collection/search-settings` | Compute and save `searchSettings` (topK, temperature, contextSize, tokenLimit) from chunk statistics |
| DELETE | `/api/documents/collections/:collection` | Delete collection |

### Files
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/documents/collections/:collection/upload` | Upload file (FormData, field `file`) |
| POST | `/api/documents/convert-selected` | Convert uploaded files to Markdown — body: `{ collection, files: [...] }` |
| DELETE | `/api/documents/collections/:collection/files/:filename` | Delete file |
| GET | `/api/documents/:collection/:filename` | Serve file |
| GET | `/api/documents/:collection/:filename/view` | View document with highlighting — query: `?search=term&line=N` |

### Embeddings (per-collection `embeddings.db`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/documents/collections/:collection/indexed` | Embedding status per file |
| POST | `/api/documents/collections/:collection/index/:filename` | Embed a document |
| DELETE | `/api/documents/collections/:collection/index/:filename` | Remove a document's embeddings |
| DELETE | `/api/documents/collections/:collection/embeddings` | Clear all embeddings for the collection |
| GET | `/api/documents/collections/:collection/embeddings-info` | Embedding stats |
| POST | `/api/documents/collections/:collection/search` | Search via embeddings — body: `{ query, limit }` |

### Document Index Cards
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/multi-search/document-index-create` | Index all docs in collection |
| POST | `/api/multi-search/document-index-create-single` | Index single doc |
| POST | `/api/multi-search/document-index-status` | Get index status |
| POST | `/api/multi-search/document-index-view` | View index for a doc |
| POST | `/api/multi-search/document-index-update` | Update index comments |
| POST | `/api/multi-search/document-index-update-all` | Update all index fields |
| POST | `/api/multi-search/document-index-remove` | Remove index cards |
| POST | `/api/multi-search/cleanup-meta-files` | Remove META_ files |

---

## Models

### GET `/api/models`
Models installed in Ollama (embedding model `nomic-embed-text` excluded, sorted). The model lists shown in the UI come from `models-list.json`.
```json
{ "models": ["gemma4:12b", "llama3.1:8b", "..."] }
```
**Rate limit**: 10 requests / 60s. **Auth**: API key.

### Sentence transformers
`GET /api/sentence-transformers/models`, `POST /api/sentence-transformers/embed` (`{ text, model }`), `POST /api/sentence-transformers/compare` (`{ text1, text2, model }`). No auth.

---

## Recommender

Backed by the local store `/Users/Shared/AIPrivateSearch/recommender/recommender-<PcCode>.json`; never the remote DB.

### GET `/api/recommender/context?model=<name>&requestedContext=<n>&ramBudgetMB=<n>`
Advises (and may clamp) a context size for a model from measured resident memory on this machine. `400` if `model` is missing.

### GET `/api/recommender/models?collection=<name>&topN=<n>&ramBudgetMB=<n>`
With `collection`: best models for the collection (default `topN` 2). Response fields include `best`, `allRanked`, `budget`, `fallback`, `note`, and:
- `source`: `collection` (data for this collection), `global` (cold-start ranking across all collections), or `none` (no benchmark data).
- `searchSettings`: `{ contextSize, topK, temperature, tokenLimit }` from the last benchmark for the best model, or `null`.

Without `collection`: a list with one entry per collection.

### POST `/api/recommender/record`
Records one run in the local store. Body: `{ model, collection?, digest?, loadedContext?, residentMB?, score?, contextSize?, topK?, temperature?, tokenLimit? }`. The server validates and bounds every field. `400` if there is nothing usable (a model plus resource data or a collection score), `500` if the write fails.
**Rate limit**: 120 requests / 60s. **Auth**: API key + CSRF.

Settings for a collection resolve as: benchmark-stored settings, then `searchSettings` computed by Process Source Files, then defaults. The computed context size is capped at 16384.

---

## Logs

### GET `/api/search-logs`
Search log entries from `/Users/Shared/AIPrivateSearch/logs/*-log.json`, newest first. Query: `startDate`, `endDate` (`YYYY-MM-DD`), `searchType`. No auth. (`GET /api/search-logs/test` returns a status message.)

### GET `/api/system-logs`
Admin only. Lists `.log`, `.json` and `.txt` files in the logs directory: `{ files: [{ name, size, modified }] }`, newest first.

### GET `/api/system-logs/file?name=<file>&lines=<n>&filter=<text>`
Admin only. Returns the last `lines` lines (default 500, max 5000) of a listed file that contain `filter` (case-insensitive, max 200 characters). Reads at most the last 8 MB. Session tokens, passwords and API keys are masked. `404` if the name is not in the listing.
```json
{ "name": "...", "size": 0, "modified": "...", "partial": false, "matched": 0, "returned": 0, "lines": [] }
```

### GET / DELETE `/api/error-log`
Central error log (`logs/error-log.json`). GET query: `limit` (default 200, max 5000), returns `{ entries }`. DELETE clears it. No auth.

### Search feedback
`POST /api/search-feedback` (`{ feedbackToken, rating: 0|1, query, collection, model, ... }`) and `GET /api/search-feedback/stats`. API key.

---

## Database (tester only)

Remote MySQL, optional. Every `/api/database/*` route needs a session logged in as the tester account (`adm-prem-test@a.com`) on a machine whose device licence validates for the tester customer; otherwise `403`. If `DB_*` settings are missing the routes return `500 { error: "Database not configured" }`.

| Method | Endpoint | Description | Rate limit |
|--------|----------|-------------|------------|
| POST | `/api/database/save` | Save a search result (full result object with metrics) → `{ success, insertId }` | 50 / 60s |
| GET | `/api/database/tests` | All rows of `searches-testresults` | 20 / 60s |
| GET | `/api/database/searches-filter-options` | Distinct `TestCategory` and `PcCode` values from `searches` | 20 / 60s |
| POST | `/api/database/transfer-to-testresults` | Body `{ testCategory, pcCode }`: replace matching rows in `searches-testresults` with those from `searches`, then delete them from `searches` | 10 / 60s |

---

## Config

No session check on these routes.

### GET `/api/config/files`
List `.json` files in the config directory.

### GET `/api/config/:filename`
Returns the parsed JSON file directly (not wrapped). Non-JSON content is returned as `{ content: "..." }`. Filenames must end in `.json` and contain no path separators.

### PUT `/api/config/:filename`
Update config file. Body: `{ content: ... }`.

### GET / POST `/api/config/subscription-tier`
Read or set `subscription-tier` (1, 2 or 3) in `app.json`.

---

## Other endpoints

| Endpoint | Description |
|----------|-------------|
| GET `/api/csrf-token` | Issue a CSRF token (`{ csrfToken }`) |
| GET `/api/version` | `{ version }` from the root `package.json` |
| GET `/api/system-info` | Chip, graphics, RAM, OS and PC code |
| GET `/api/licensing/status`, POST `/api/licensing/activate` (`{ email }`), GET `/api/licensing/system-info`, POST `/api/licensing/refresh` | Device licence. Also mounted at `/api/device-licensing/*` |
| GET `/api/tier-access/config` | Tier access configuration (no auth) |
| POST `/api/tier-access/check-access`, GET `/api/tier-access/access-matrix` | Session |
| GET `/api/subscription/info`, GET `/api/subscription/feature/:featureName` | Session |
| `/api/breadcrumbs` | `POST /crumb`, `POST /report`, `GET /`, `DELETE /`, `GET /download` |
| `POST /api/save-test-results`, `GET /api/test-results` | Local test result files in the repo `test-results/` directory |

Unmatched `/api/*` paths return `404 { error: "API endpoint not found", path }`.

---

## Error Format

Route handlers mostly return `{ "error": "message" }`, sometimes with `success: false`, `message` or `details`. Errors that reach the global handler return:

```json
{ "success": false, "error": "message" }
```
Errors are also written to the central error log.

---

## Rate Limits Summary

In-memory, per client IP and route; exceeding returns `429 { error: "Too many requests" }`.

| Endpoint | Limit |
|----------|-------|
| `POST /api/search` | 30 req / 60s |
| `GET /api/models` | 10 req / 60s |
| `POST /api/recommender/record` | 120 req / 60s |
| `POST /api/database/save` | 50 req / 60s |
| `GET /api/database/tests`, `/searches-filter-options` | 20 req / 60s |
| `POST /api/database/transfer-to-testresults` | 10 req / 60s |

---

**Version**: 22.01 | Config files served from `/Users/Shared/AIPrivateSearch/config/`
