# AIPrivateSearch API Reference

**Base URL**: `http://localhost:<backend-port>` (the server listens on `127.0.0.1` only; there is no remote access)

> The backend port is read from `app.json` (`ports.backend`); the shipped default is 56306. The browser gets the base URL from `window.API_BASE_URL`, set by `shared/utils/apiConfig.js`.

## Authentication model

Every `/api` request gets the origin check; every POST/PUT/PATCH/DELETE also needs a CSRF token. Nothing depends on `NODE_ENV` (since v22.02).

| Routes | Enforcement |
|--------|-------------|
| All `/api/*` | Origin check: `http://localhost` / `http://127.0.0.1` on the frontend and backend ports from `app.json`; requests without an `Origin` header pass; otherwise `403 "Forbidden origin"` |
| All `/api/*` POST/PUT/PATCH/DELETE | CSRF token in `X-CSRF-Token` (or body `_csrf`) from `GET /api/csrf-token`; valid 1 hour; `403 "CSRF token missing|invalid|expired"` |
| `/api/auth/*` | Login and `create-and-login-admin` (loopback only) are open, with a per-email login throttle (`429`); the rest need a session (`Authorization: Bearer <sessionId>`) |
| `/api/subscription/*`, `/api/tier-access/check-access`, `/api/tier-access/access-matrix` | Session |
| `/api/system-logs/*` | Session + `admin` role |
| `/api/database/*` | Session + tester session + tester licence check |
| `POST /api/search`, `GET /api/models`, `/api/recommender/*`, `/api/search-feedback/*`, `/api/multi-search/*`, `/api/sentence-transformers/*`, `/api/search-logs`, `GET /api/error-log`, `GET /api/breadcrumbs` and `/download`, `POST /api/save-test-results`, `GET /api/test-results` | Session |
| `/api/documents/*` | Session, except `GET /api/documents/:collection/:filename` and `/view` (opened as links in a new tab; loopback only) |
| `DELETE /api/error-log`, `DELETE /api/breadcrumbs`, `PUT /api/config/:filename` | Session + `admin` role |
| `POST /api/config/subscription-tier` | Session; only the caller's own tier is accepted (`403` otherwise) |
| `GET /api/config/*`, `GET /api/tier-access/config`, `/api/licensing/*`, `/api/device-licensing/*`, `POST /api/breadcrumbs/crumb` and `/report`, `GET /api/csrf-token`, `/api/version`, `/api/system-info` | No session (needed before login or by the server's own flows); origin check applies, POSTs need CSRF |

`x-api-key`, `API_KEY` and `ADMIN_KEY` are no longer used for authentication. Sessions expire after `bearer-token-timeout` seconds of inactivity (`app.json`); a session with less than half its time left is extended to the full timeout on use. A `401 "Authentication required"` means the session is missing, expired or logged out.

**Client:** `shared/utils/apiConfig.js` wraps `window.fetch` on every page. Requests to `API_BASE_URL/api/` get `Authorization` automatically when logged in and, for state-changing methods, `X-CSRF-Token`. A `403 "CSRF token..."` is retried once with a fresh token. Other callers (scripts, `curl`) must do both themselves.

---

## Authentication

### POST `/api/auth/login`
```json
// Request
{ "email": "user@example.com", "password": "..." }

// Response
{ "success": true, "sessionId": "...", "user": { "id": "...", "email": "...", "userRole": "admin", "subscriptionTier": "premium" } }
```
Errors: `400` missing email/password, `401` invalid credentials, `429` `Too many failed logins for this account. Try again in N minute(s).` (5 failed logins for the email within 15 minutes; a successful login clears the count; in memory, cleared on server restart), `403` tester account on a machine not licensed to the tester customer. The tester account (`adm-prem-test@a.com`) returns `userRole: "admin"`, `subscriptionTier: "premium"`, `tester: true`.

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
`400` for an invalid email, a password shorter than 8, or an invalid tier. If the email already exists, the password must match (`401` otherwise); the same login throttle applies (`429`). Returns `{ success, user, sessionId }`.

---

## Search

### POST `/api/search`
Search ONE collection, with optional AI scoring. `collection` is required: a request without one (or without a `searchType` when `useIntelligence` is false) is refused with `400`. There is no search without documents. `sourceType` is no longer sent; responses carry `"sourceType": "Local Documents Only"`.

A plain model answer with no documents exists only for the tester pages: `POST /api/tester-model` (tester session on a licensed machine only; same body without `collection`, `searchType` and `topK`; the response has `"sourceType": "Local Model Only"`). Test-n-Save and Result Analyst use it.

```json
// Request
{
  "query": "string",
  "model": "gemma4:12b",
  "collection": "collection-name",
  "searchType": "auto | line-search | document-search | smart-search | hybrid-search | ai-document-chat",
  "score": false,
  "scoreModel": "granite4.2:3b",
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
- An unknown `searchType` (for example the removed `document-index`, v22.04) fails with `500` "Unknown search method".
- A scoring failure is logged and the response is returned without `scores`.

**Query Intelligence Layer** — when `searchType` is `"auto"` (or omitted), the server analyzes the query, may improve it, and auto-selects a search method and parameters.

- `searchType: "auto"` requests automatic method selection.
- `useIntelligence` (boolean, default `true`) is the only way to disable analysis/improvement/auto-selection.
- `testCode` present means test mode: flagged in `queryMetadata.testMode`, but the intelligence layer still runs. Any `searchType`, `temperature`, `topK`, `context` and `systemPrompt` supplied by the test are kept; auto-selection and auto-configuration fill in only missing values. Send `useIntelligence: false` to run a test with the layer off.
- If the layer itself fails, the request fails with `500` (no silent fallback).

**Rate limit**: 30 requests / 60s. **Auth**: session + CSRF (see above).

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
| POST `/api/multi-search/smart-search` | Semantic embeddings |
| POST `/api/multi-search/hybrid-search` | Keyword + semantic, with answer generation |
| POST `/api/multi-search/ai-document-chat` | Ollama + document context |

`GET /api/database/transfer-preview?testCategory=…&pcCode=…` (tester session only) returns `{ success, toMove, toReplace }`: the rows a transfer would move from `searches` and the rows it would delete from `searches-testresults`. `POST /api/database/transfer-to-testresults` then replaces and moves them in one transaction. It copies every column except `id`; `searches-testresults` assigns its own ids (v22.48).

`GET /api/database/status` (tester session only) returns `{ success, configured, missing, message }` for the tester's `.env-aips-db` settings; it never returns the values. The Test menu calls it before opening a page.

`hybrid-search` and `ai-document-chat` accept `options.score: true` with `options.scoreModel` and `options.collection`. The answer is then scored and the response gains `scores` (with `total` 0-100) or `scoringError`; the score is recorded in the recommender store (settings are not). `hybrid-search` and `ai-document-chat` also record the answering model's resident memory in the local recommender store (best effort).

### GET `/api/multi-search/methods`
Available search methods and descriptions.

### GET `/api/multi-search/collections`
Available document collections.

---

## Documents

All `/api/documents/*` routes need a session except the two document GET routes under Files.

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
| GET | `/api/documents/:collection/:filename` | Serve file (no session; loopback only) |
| GET | `/api/documents/:collection/:filename/view` | View document with highlighting — query: `?search=term&line=N` (no session; loopback only) |

### Embeddings (per-collection `embeddings.db`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/documents/collections/:collection/indexed` | Embedding status per file |
| POST | `/api/documents/collections/:collection/index/:filename` | Embed a document |
| DELETE | `/api/documents/collections/:collection/index/:filename` | Remove a document's embeddings |
| DELETE | `/api/documents/collections/:collection/embeddings` | Clear all embeddings for the collection |
| GET | `/api/documents/collections/:collection/embeddings-info` | Embedding stats |
| POST | `/api/documents/collections/:collection/search` | Search via embeddings — body: `{ query, limit }` |

---

## Models

### GET `/api/models`
Models installed in Ollama (embedding model `nomic-embed-text` excluded, sorted). The model lists shown in the UI come from `models-list.json`.
```json
{ "models": ["gemma4:12b", "ministral-3:8b", "..."] }
```
**Rate limit**: 10 requests / 60s. **Auth**: session.

### Sentence transformers
`GET /api/sentence-transformers/models`, `POST /api/sentence-transformers/embed` (`{ text, model }`), `POST /api/sentence-transformers/compare` (`{ text1, text2, model }`). Session required.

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
**Rate limit**: 120 requests / 60s. **Auth**: session + CSRF. All `/api/recommender/*` routes (GET and POST) need a session.

Settings for a collection resolve as: benchmark-stored settings, then `searchSettings` computed by Process Source Files, then defaults. The computed context size is capped at 16384.

---

## Logs

### GET `/api/search-logs`
Search log entries from `/Users/Shared/AIPrivateSearch/logs/*-log.json`, newest first. Query: `startDate`, `endDate` (`YYYY-MM-DD`), `searchType`. Session required. (`GET /api/search-logs/test` returns a status message.)

### GET `/api/system-logs`
Admin only. Lists `.log`, `.json` and `.txt` files in the logs directory: `{ files: [{ name, size, modified }] }`, newest first.

### GET `/api/system-logs/file?name=<file>&lines=<n>&filter=<text>`
Admin only. Returns the last `lines` lines (default 500, max 5000) of a listed file that contain `filter` (case-insensitive, max 200 characters). Reads at most the last 8 MB. Session tokens, passwords and API keys are masked. `404` if the name is not in the listing.
```json
{ "name": "...", "size": 0, "modified": "...", "partial": false, "matched": 0, "returned": 0, "lines": [] }
```

### GET / DELETE `/api/error-log`
Central error log (`logs/error-log.json`). GET query: `limit` (default 200, max 5000), returns `{ entries }`. DELETE clears it and needs an admin session; GET needs a session.

### Search feedback
`POST /api/search-feedback` (`{ feedbackToken, rating: 0|1, query, collection, model, ... }`) and `GET /api/search-feedback/stats`. Session.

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

`GET` routes need no session. `PUT /api/config/:filename` needs an admin session; `POST /api/config/subscription-tier` needs a session.

### GET `/api/config/files`
List `.json` files in the config directory.

### GET `/api/config/:filename`
Returns the parsed JSON file directly (not wrapped). Non-JSON content is returned as `{ content: "..." }`. Filenames must end in `.json` and contain no path separators.

### PUT `/api/config/:filename`
Update config file (admin session). Body: `{ content: ... }`.

### GET / POST `/api/config/subscription-tier`
Read (open) or set (session) `subscription-tier` (1, 2 or 3) in `app.json`. The POST accepts only the logged-in user's own tier, else `403`.

---

## Other endpoints

| Endpoint | Description |
|----------|-------------|
| GET `/api/csrf-token` | Issue a CSRF token (`{ csrfToken }`); valid 1 hour, up to 5000 kept |
| GET `/api/version` | `{ version }` from the root `package.json` |
| GET `/api/system-info` | Chip, graphics, RAM, OS and PC code |
| GET `/api/licensing/status`, POST `/api/licensing/activate` (`{ email }`), GET `/api/licensing/system-info`, POST `/api/licensing/refresh` | Device licence. Also mounted at `/api/device-licensing/*` |
| GET `/api/tier-access/config` | Tier access configuration (no session) |
| POST `/api/tier-access/check-access`, GET `/api/tier-access/access-matrix` | Session |
| GET `/api/subscription/info`, GET `/api/subscription/feature/:featureName` | Session |
| `/api/breadcrumbs` | `POST /crumb`, `POST /report`, `GET /` and `GET /download` (session), `DELETE /` (admin); `POST /crumb` and `/report` need no session |
| `POST /api/save-test-results`, `GET /api/test-results` | Local test result files in the repo `test-results/` directory (session) |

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

**Version**: 22.54 | Config files served from `/Users/Shared/AIPrivateSearch/config/`
