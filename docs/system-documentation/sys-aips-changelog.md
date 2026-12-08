# AIPrivateSearch Changelog

All notable changes to this project are documented here.
Format: `vMAJOR.MINOR: Description`

---

## v21.43
- Full-prompt capture: the search record now stores what the model actually received, not just parameters. New DB columns on `searches` and `searches-testresults`:
  - `FullPrompt` — the exact assembled prompt sent to the model (AI Document Chat: domain context + instructions + injected document excerpts + question; direct/non-document path: the query)
  - `SystemPromptText` — the resolved system-prompt text (previously only the prompt name was stored)
  - `OriginalPrompt` — the user's query before query-intelligence improvement
  - `QueryWasImproved` — whether the intelligence layer rewrote the query
  - `DetectedQueryType` — fact / analysis / creative
- `AIDocumentChat` now returns its assembled `fullPrompt`; the search route surfaces `systemPromptText`, `originalQuery`, `wasImproved`, `detectedType`, and `fullPrompt`, and the client `exportToDatabase` maps them into the new columns
- Requires the accompanying DB migration (ALTER TABLE adding the 5 columns to both tables); see `docs/system-documentation/aips-fullprompt-capture-migration.sql`

## v21.42
- Fixed Hybrid Search returning only one of several relevant documents and showing Keyword 0%:
  - Merge now keys on document identity (normalized filename) instead of two mismatched synthetic IDs, so keyword and semantic scores actually combine (keyword contribution is no longer always 0%)
  - Semantic chunks are deduped per document (keep best score), so sibling documents are no longer crowded out by multiple chunks of one file
  - Hybrid index is now rebuilt per collection (was a once-only shared singleton that served a stale, desynced TF-IDF index for every collection after the first)
- Verified against Sample_Law-Office: "durable power of attorney" now returns all three POA documents with non-zero keyword scores

## v21.41
- PDF extraction now uses the `unpdf` npm library (pure JS, requires Node ≥22) instead of the `pdftotext`/poppler system binary — removes the brew dependency that silently corrupted PDF collections on hosts without poppler
- Document processing is now fail-hard: all format processors throw on extraction failure instead of writing `[Error extracting …]` placeholder text into the `.md` (which previously poisoned the vector index)
- Database is now **required** at this version: the server fails fast at startup if any `DB_*` variable is missing (no silent localhost/blank-password defaults). Note: made optional again in v21.65.
- Removed silent config/credential fallbacks (Category 1): server ports now come solely from `app.json` via `AppConfig.getPorts()`; custmgr host/protocol required from config
- Removed feature-degradation silent fallbacks (Category 2): Query Intelligence Layer and `QueryAnalyzer` now throw (HTTP 500) on failure instead of defaulting to `type:'analysis'`; metadata model selection and document NLP/AI analysis fail hard instead of indexing placeholder metadata
- Removed privilege-escalation default (Category 3): admin creation requires an explicit `subscriptionTier` (no silent grant of "professional"); least-privilege tier defaults retained as fail-closed
- Removed `load-aiss.command` and `clear-browser-cache.sh` and all references; install/update is via `aiprivatesearch.app` (Install/Update)
- Docs: ports now referenced from `app.json` config instead of hardcoded 3000/3001; DB documented as required at this version (made optional in v21.65); updated remote Mac test plan for all v21.41 behaviors

## v21.40
- Query Intelligence Layer now applies to test scenarios: sending a `testCode` no longer bypasses analysis/query-improvement. Tests' explicit method and parameters are still preserved; only `useIntelligence: false` disables the layer
- `test-collections.html` now sends `searchType: 'auto'` instead of hardcoding `ai-document-chat`, so query-intelligence determines the method per query (e.g. fact queries route to Hybrid Search). Explicit temperature/context/topK per test are still preserved
- Updated backend validation script (`test-query-intelligence.mjs`) and API/search-methods docs to reflect the new test behavior

## v21.39
- Added Query Intelligence Layer: Auto mode analyzes queries, improves vague ones, and auto-selects the best search method and parameters
- New endpoint `POST /api/search/analyze-query` returns query classification, improvement, and recommended method/params
- Main search route (`POST /api/search`) accepts `searchType: "auto"` and `useIntelligence`, and returns a `queryMetadata` object
- Test mode (`testCode` present) bypasses the intelligence layer by default so existing test results stay comparable
- AI Search page: added Auto/Advanced mode toggle and 🧠 Smart Search Details panel (Auto mode runs the single recommended method, falling back to Hybrid Search for non-AI recommendations)
- Added `test-query-intelligence.html` page to exercise the analyze-query endpoint
- Documentation: updated user guide (Using Auto Mode), search methods (Automatic Method Selection), and API reference
- Security: new frontend code uses `class="hidden"` and `.textContent`/`.appendChild` (no inline styles or innerHTML)

## v20.22 (current)
- Unified footer: index.html now uses shared footer.html
- Removed hardcoded footer and Team members section from index.html
- Added app-version span to custmgr and web app footers
- Added .env-aips to .gitignore

## v20.21
- Fixed menu: reverted to inline style display approach
- Updated nav links to exact-search.html and ai-search.html
- Removed dead .menu-exact-search / .menu-ai-search CSS classes from tier-access.json
- Added dual CSS classes to nav elements for forward compatibility

## v20.20
- Added Exact Search page (exact-search.html): Multi-Mode layout, Non-AI methods only
- Added AI Search page (ai-search.html): Multi-Mode layout, AI methods only
- Updated menu to use new focused pages
- Fabric+Ollama pipeline tested and working
- Updated tier access manager and license checker to use classList

## v20.19
- Enhanced Fabric integration plan: PII safety, sanitized domain templates
- Added resilience patterns, circuit breaker, graceful degradation
- Created safeDomainContext.json, pattern versioning docs

## v20.18
- Completed Fabric server install on formr (systemd, port 8081, fabric.formr.net)
- Line Search scoring improvements: deduplication, AND default, max 50 results
- Added aips-fabric-install.md and aips-fabric-integration.md

## v20.17
- Line Search enhancements: result deduplication (merge adjacent matches within 4 lines)
- QueryProcessor default changed from OR to AND
- Max 50 results cap
- Added version number to app footer

## v20.16
- Unified document viewer highlighting across all search types
- Always-on wildcard matching for Line Search, Document Search, Document Index Cards
- Removed wildcard checkbox UI
- Show first 5 results with expandable "Show all X results" link
- Fixed search page rendering to match multi-mode path
- Document Index excerpt highlighting fix
- Added update-aips.sh for remote Mac deployment

## v20.15
- Fixed device registration: removed dead create-license call
- Unified document viewer: server /view endpoint accepts ?search=term
- LineSearch documentPath changed to relative URL with &search= param
- commonResultFormatter.js passes window._lastSearchQuery to all document links
- 2-004 multi-search test plan: 14 steps, 12 passed

## v20.00 – v20.14
- Major version 20: licensing system, tier access, role-based menu visibility
- MySQL integration for test result storage
- Multi-mode search page with 7 search methods
- Document collections management
- Scoring system: 1-3 scale, weighted (Accuracy 3x, Relevance 2x, Organization 1x)
- Session-based authentication
- ESLint security hooks

---

## Version Numbering
- Minor bump: `release` → increments by 0.01 (e.g. 20.21 → 20.22)
- Major bump: `release N` → sets to N.00 (e.g. `release 21` → 21.00)
