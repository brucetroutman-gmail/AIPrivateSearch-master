# AIPrivateSearch ToDo

**Version**: 22.07 | Active task tracking

---

touch ups:
1. Pccode tooltips are not working
2. if 3 results in anaswers are shown then another run has 2 result, 3 cards are still showing.

---

## OPEN ITEMS (v22.04)

### O-001 — Development-Mode Bypass ✅ v22.02
`NODE_ENV=development` used to make API-key `requireAuth` and CSRF checks pass.
- [x] Gather CSRF log data (not needed; bypass removed outright)
- [x] Remove dev bypasses in `csrf.mjs` (no `NODE_ENV` branches anywhere)
- [x] Replace API-key `requireAuth` with session auth (`requireAuth` / `requireAdminAuth` need a session; `x-api-key`, `API_KEY`, `ADMIN_KEY` unused)
- [x] Make `validateOrigin` read ports from `app.json` (applied to every `/api` request)

### O-002 — Routes Without CSRF/Session Checks ✅ v22.02
- [x] Add CSRF/session checks to `/api/documents`, `/api/config`, `/api/multi-search` (plus sentence-transformers, recommender, search-logs, error-log, breadcrumbs, test results)
- [x] Require authentication on `POST /api/config/subscription-tier` (session; own tier only)

### O-003 — Transfer to Test Results Visible to Tester Account
It deletes rows from `searches` after copying.
- [ ] Hide it from the tester account or stop it deleting source rows

### O-004 — Classic Search / AI Search Cleanup ✅ v22.04
- [x] Hardcoded parameter fallbacks removed from classic `search.js`. If the temperature/context/tokens/topK lists do not load, the page shows "Search settings are not loaded. Reload the page." and does not search
- [x] AI Search keeps its Auto/Advanced toggle (owner decision)

### O-005 — Benchmark Measurement
- [ ] Capture real `prompt_eval_count` (deferred)
- [ ] Add a cross-scorer (scorer `gemma4` currently scores its own answers)

### O-006 — Installer (aiprivatesearchweb)
- [ ] Commit and release the launcher wait-for-servers change in `installer/build-start-app.sh`
- [ ] Rebuild the DMG

### O-007 — custmgr Device Limit
- [ ] Enforce the per-customer device limit in `register-device`
- [ ] Confirm bonnie's licence allows enough devices for all tester machines (each tester machine is licensed to her by design)

### O-008 — Stale Historical Docs ✅ v22.07
- [x] Finished plans, specs, reviews, test results and the old tester guide moved to `docs/system-documentation/archive/` (22 files, plus the completed `aips-Test-plan-11-09.md` and the old `aips-installer-updater.zip`). Kept in place as current references: `aips-best-ollama-models-2026.md`, `aips-collection-process-source-steps.md`, `aips-tailscale-connect.md`, and `docs/aips-tester-setup.md` (current tester guide)

### O-009 — ESLint Warnings
- [ ] Clear the 2 harmless warnings in `security/eslint.security.config.mjs`

### O-010 — Sample Accounts Shipped with Password 123
`data/users.json` holds five sample accounts (including admin `adm-std@a.com`) with password `123`. Kept deliberately while testing (owner decision).
- [ ] Remove the sample accounts (and the seeding in `start.sh`) before release to customers

### O-011 — Document View/Raw GET Routes Open to Local Processes
`GET /api/documents/:collection/:filename` and `/view` need no session (links open in a new tab and cannot send headers). Loopback only.
- [ ] Decide on a session-bound alternative (for example a short-lived link token)

### O-012 — Unauthenticated Breadcrumb Write
- [ ] `POST /api/breadcrumbs/crumb` has no session check (CSRF + origin only); decide whether to require a session

### O-013 — Account Security Gaps
- [ ] No MFA
- [ ] No password reset
- [ ] CSRF tokens and the login throttle are in memory (cleared on server restart)
- [ ] Tester gate is a convenience gate, not a security boundary

### O-014 — Dev Script `test-query-intelligence.mjs` ✅ v22.04
- [x] Script deleted in v22.04 (it stopped working in v22.02)

---

## IMMEDIATE PRIORITY

### I-001 — Fix ScoringService Path Bug ✅ v20.51
`ScoringService.mjs` uses a hardcoded relative path to load `score-settings` config:
```
path.join(process.cwd(), '..', '..', 'client', 'c01_client-first-app', 'config', 'score-settings')
```
This resolves to `/Users/Shared/AIPrivateSearch/client/...` which does not exist.
Should use `AppConfig.getConfigLocation()` like all other services.
- [x] Fix path in `ScoringService.mjs` to use `AppConfig.getConfigLocation()`
- [x] Verify server starts cleanly with `node server/s01_server-first-app/server.mjs`

### I-002 — User Feedback (Thumbs Up/Down) ✅ v20.52
Cannot measure 80% good response goal without feedback data.
- [x] Add thumbs up/down buttons to AI Document Chat response in UI
- [x] Log feedback to `logs/search-evaluations.jsonl` — include query, collection, model, parameters, rating
- [x] Add feedback endpoint `POST /api/search-feedback`
- [x] Show feedback confirmation to user

### I-003 — Release Uncommitted Changes ✅ v20.52
Current repo has AIDocumentChat exhaustive query fix and fetch timeout fix not yet released.
- [x] Sync installed app → repo (release command)
- [x] Commit and push v20.53

---

## ACTIVE DEVELOPMENT

### A-001 — Embedding-Based Query Type Detection ✅ v20.56
Replaced keyword-based exhaustive query detection with TF-IDF + keyword boost classifier using `natural` package.
Query types: `fact` | `analysis` | `creative` | `general`
Each type adjusts temperature, topK, contextSize automatically.
- [x] Implement TF-IDF + keyword prototype classifier (`queryTypeDetector.mjs`)
- [x] Detect query type on each AI Document Chat search
- [x] Apply modifiers to parameters before search
- [x] Fix context size bug — analysis/creative always expand, no confidence penalty
- [x] Single-doc collections skip PRF, use query keywords only + similarity gap filter
- [x] Multi-doc PRF now expands from top-ranked file only, not all files

### A-002 — Test Query Set + Baseline Measurement
Required before BM25/reranking experiment.
- [ ] Define 15 diverse queries across 4 collections (fact, list, analysis, ambiguous)
- [ ] Document expected answers for each query
- [ ] Run all queries with current system, rate responses (good/bad)
- [ ] Record baseline score (e.g. 9/15 = 60%)

### A-003 — BM25 + LLM Reranking Experiment
Validate whether these improve results — implement, test against baseline, keep or discard based on data.
- [ ] Implement BM25 as parallel retrieval path alongside cosine similarity
- [ ] Merge BM25 + cosine results before PRF expansion
- [ ] Run test query set, compare to baseline
- [ ] Implement LLM reranking as optional post-retrieval step
- [ ] Run test query set with reranking, compare to baseline
- [ ] Decision: keep or discard each based on data

### A-004 — Mixed Collection Profile
Current system only detects `structured` vs `long prose`. Add `mixed` profile for collections like Law-Office (short chunks, analytical answers needed).
- [ ] Add `mixed` profile to search-settings calculation
- [ ] Adjust temperature and tokenLimit for mixed profile
- [ ] Re-run Process Source Files on Law-Office, Family-Documents
- [ ] Verify improved settings

### A-005 — Improved topK Formula
Replace linear formula with logarithmic for better large-collection coverage.
```
Current:  min(30, max(10, ceil(n * 0.05)))
Proposed: min(45, max(10, ceil(n * 0.042 + log2(n+1) * 2.2)))
```
- [ ] Update search-settings endpoint formula
- [ ] Re-run Process Source Files on all collections
- [ ] Verify My-Literature topK increases from 30 to ~45

### A-007 — Breadcrumb Logging Fixes
- [ ] Verify `search_submitted` crumb appears after search on AI Search page
- [ ] Verify `search_submitted` crumb appears after search on Search page
- [ ] Verify `page_load` crumbs appear for each page visited
- [ ] Test full trail: login → search → exact search → logout
- [ ] Verify error crumbs trigger POST to `/api/breadcrumbs/report`

---

## SEARCH & AI QUALITY

### Q-001 — AI Document Chat: P001 and P007 Missing from Cancer Query
P001 (Osteosarcoma) and P007 (Ewing sarcoma) not appearing in top chunks for cancer query.
Low cosine similarity to "cancer" query despite being cancer patients.
- [ ] Investigate why P001/P007 rank below topK threshold
- [ ] Test after embedding-based query type detection (A-001) is implemented

### Q-002 — Exhaustive Query Detection Refinement
Current keyword pattern (`find`, `show`, `list`, `all`, etc.) is too broad — matches almost every query.
PRF expansion then matches all 25 chunks in Medical-Practice, sending 17 to model.
- [ ] Narrow exhaustive detection to only trigger when keyword-filtered > topK
- [ ] Consider minimum confidence threshold before expanding chunk limit
- [ ] Test that normal queries still respect topK

### Q-003 — Mistral 7b Timeout
Mistral 7b times out even with 5-minute timeout on 17-chunk prompts.
- [ ] Investigate if issue is model loading time vs. inference time
- [ ] Consider streaming response instead of `stream: false`
- [ ] Test with smaller prompt (topK=5) to isolate loading vs. inference

### Q-004 — Embedding Fails for Large Documents
Error: `Ollama embedding error: 500 - input length exceeds context length`
Affects large documents that exceed nomic-embed-text's 2048 token context.
- [ ] Detect oversized chunks before embedding
- [ ] Split oversized chunks further before embedding
- [ ] Show clear user-facing error instead of silent failure

---

## COLLECTIONS & DATA

### C-001 — Medical-Practice-II: Add to Search Settings
Medical-Practice-II has 6 docs, 21 chunks. Process Source Files generates settings correctly.
- [ ] Verify all 5 JSON files convert and embed correctly
- [ ] Test normalized data queries across patient_info + patient_medical_histories + medications

### C-002 — Sample_ Collections: Re-run Process Source Files
After collection name fix (name field now matches folder name), all collections need settings regenerated.
- [ ] Re-run Process Source Files on all 11 Sample_ collections
- [ ] Verify View Manifest shows correct name and searchSettings for each

### C-003 — DocType-Test Collection
Verify all 19 document types convert and embed correctly.
- [ ] Test each file type converts without error
- [ ] Verify embeddings created for all 19 files

---

## SYSTEM & INFRASTRUCTURE

### S-001 — Architectural Rule: Ollama Calls Through SearchOrchestrator
All AI model interactions must go through SearchOrchestrator → search method classes.
No route or client should call `http://localhost:11434/api/generate` directly.
- [ ] Audit all routes and client files for direct Ollama calls
- [ ] Add code comment to `SearchOrchestrator.mjs` documenting this rule
- [ ] Add to `sys-aips-contributing.md`

### S-002 — Update Installer for Sample_ Collections
Update script already syncs Sample_ folders. Verify on fresh install.
- [ ] Test fresh install — confirm all 11 Sample_ folders land correctly
- [ ] Test Update — confirm Sample_ folders are replaced, user collections untouched
- [ ] Verify collection.json name fields are correct after install

### S-003 — Server Startup Reliability
Server crashes on manual start due to ScoringService path bug (see I-001).
After fix, verify clean startup in all environments.
- [ ] Test `node server/s01_server-first-app/server.mjs` from repo directory
- [ ] Test startup via aipr.app start button
- [ ] Test startup after Update on remote Mac

---

## USER EXPERIENCE

### U-001 — Search Page: Collection Dropdown Width
Collection dropdown on Search page may still truncate Sample_ names.
- [ ] Verify `Sample_Medical-Practice-II` displays fully on Search page
- [ ] Verify on AI Search page

### U-002 — AI Search: Parameter Labels
Temperature, Context, Tokens, TopK labels added in v20.49.
- [ ] Verify labels display correctly on all screen sizes
- [ ] Verify prem-only hiding works correctly for non-premium users

### U-003 — Collections Editor: View Manifest
View Manifest button added in v20.50.
- [ ] Test shows correct name, searchSettings, documents for each collection
- [ ] Test with legacy collection (no manifest) — verify graceful error

---

## ANALYTICS & MONITORING

### M-001 — Search Evaluation Logging
Log all AI Document Chat searches to `logs/search-evaluations.jsonl`.
Include: query, collection, model, parameters, chunks sent, response, latency.
Prerequisite for measuring 80% good response goal.
- [ ] Implement logging in AIDocumentChat.mjs
- [ ] Add analytics endpoint `GET /api/search-analytics`
- [ ] Add basic analytics view to Options page

---

## FUTURE / ROADMAP

- Multi-turn conversation memory for AI Document Chat
- Per-collection embedding model selection
- Visual analytics dashboard
- A/B testing interface for parameter tuning
- Mobile-responsive design
- Search history and saved searches
- Bulk document upload with progress
- Admin dashboard with usage analytics
- HIPAA compliance documentation
- Marketing website / landing page
- **LanceDB migration** — replace SQLite vector storage with LanceDB for native ANN indexing. Recommended when any collection exceeds ~5,000 chunks or search latency becomes noticeable. Requires re-embedding all collections and rewriting `UnifiedEmbeddingService`. Not a bottleneck at current collection sizes.

---

## LIGHTWEIGHT ENTITY GRAPH

For structured record collections (Medical, HR, Law), build a simple entity index during Process Source Files to enable reliable relationship queries without full GraphRAG complexity.

**Problem it solves**: "Find all patients with cancer" misses patients whose records use `sarcoma`, `tumor` etc. instead of the word "cancer". Standard RAG retrieves by similarity — guaranteed exhaustive retrieval requires traversing entity relationships.

**Approach**: During Process Source Files Step 1 (Convert), extract entities from each converted `.md` file using the already-running LLM. Store as a simple JSON index per collection — no graph database needed.

**Structure** (`entity-index.json` in collection folder):
```json
{
  "entities": [
    {
      "chunkId": "chunk_1",
      "filename": "patient_info.md",
      "entities": {
        "patient_id": "P002",
        "name": "Maria L. Gonzalez",
        "conditions": ["Type 2 diabetes", "Osteoarthritis"],
        "medications": ["Metformin", "Oxycodone"],
        "procedures": ["Hip replacement"]
      }
    }
  ]
}
```

**Query use**: When AI Document Chat detects a relationship query ("find all patients with X"), search the entity index first to guarantee all matching chunks are included, regardless of topK or embedding similarity.

**Collections that benefit most**: Medical-Practice, Medical-Practice-II, Human-Resources, Law-Office

**Collections with low benefit**: Federalist-Papers, My-Literature, USA-History (prose — no structured entities)

**Prerequisites before starting**:
- [ ] Establish baseline measurement from feedback data (I-002)
- [ ] Complete BM25 + reranking experiment (A-003)
- [ ] Implement embedding-based query type detection (A-001)

**Tasks**:
- [ ] Define entity schema per collection profile (medical / legal / HR / general)
- [ ] Add entity extraction step to Process Source Files (Step 2b — before Embed)
- [ ] Store `entity-index.json` in collection folder
- [ ] Add entity index lookup to AIDocumentChat for relationship queries
- [ ] Fall back to standard PRF expansion when no entity index exists
- [ ] Test: "Find all patients with cancer" — verify all 11 returned
- [ ] Test: "Which employees have CDL expiring in 30 days?" on Human-Resources
- [ ] Test: "Who are the beneficiaries in John Smith's trust?" on Law-Office
- [ ] Measure improvement vs baseline

---

## RECENTLY COMPLETED

### v22.04
- Document Index Cards removed entirely: the `document-index` search method, index-card creation/view/edit/export/remove, `DocumentIndex.mjs`, `NLPAnalytics.mjs`, the `/api/multi-search/document-index*` and `cleanup-meta-files` routes, `documentIndexSearchCommon.js`, the dead editor code in `collections-editor.html`, the Guides link and Videos demo card 05. The app has 6 search methods. `POST /api/search` with `searchType: "document-index"` returns HTTP 500 "Unknown search method"
- Multi-mode search page no longer throws before every search (it cleared a removed container)
- O-004: classic `search.js` has no parameter fallbacks and no stale `qwen2:0.5b` preselection; AI Search keeps Auto/Advanced (owner decision)
- O-014: `test-query-intelligence.mjs` deleted

### v22.02
- Security fixes: no `NODE_ENV` bypasses; origin check on every `/api` request; CSRF on all state-changing requests; API-key auth replaced by session auth; sessions required on previously open routes (O-001, O-002); client `apiConfig.js` adds `Authorization` and `X-CSRF-Token`; idle session timeout; per-email login throttle; licence checker no longer caches a "server not responding" result

### v21.91 – v22.00
- v22.00: tester access decided at login from the tester email; no `TESTER_*` settings
- v21.99: Search page drops Auto/Advanced toggle
- v21.98: `apiConfig.js` loaded on 12 pages that lacked it; `localhost:3001` fallbacks removed
- v21.97: header/footer load first with retry; v21.96: home page never redirects
- v21.93 – v21.95: tester login and `/api/database/*` require a valid device licence
- v21.91 – v21.92: shared tester account; `tools/testdb.sh`

### v21.84 – v21.90
- Loopback-only listeners, scrypt password hashing, no default admin, debug endpoints removed, System Logs tab, silent fallbacks replaced with hard errors

### v21.60 – v21.83
- Model/PC-aware recommender, per-collection Benchmark, Bulk Operations, AI Search Models checkbox list, remote DB optional (see `sys-aips-changelog.md`)

### v20.50
- Fixed `collection.json` name field mismatch for all 10 Sample_ collections
- Added View Manifest button to Collections Editor
- Updated `aips-collection-process-source-steps.md` documentation

### v20.49
- AI Search page: labeled dropdowns for Temperature/Context/Tokens/TopK
- Collection select full width in shared styles

### v20.48
- Per-collection search settings (topK/temp/contextSize/tokenLimit) calculated and stored in collection.json
- parameterManager loads all 4 dropdowns from config JSON files
- Collection change → auto-applies searchSettings to all 4 dropdowns
- Removed No Limit token option
- Fixed model.html script load order (apiConfig.js before license-checker.js)
- Removed index card UI from all pages (backend code preserved)
- Process Source Files: all steps now awaited, no silent failures

### v20.47
- Fix collection.json name field for Sample_ prefix
- Add View Manifest button

### v20.46
- Redesigned index cards: slim 12-field schema, 10-field AI prompt with fabric vocabulary
- Removed NLP dependency from index card generation

### v20.45
- Replaced hardcoded synonym map with PRF (Pseudo-Relevance Feedback) query expansion
- Collection vocabulary drives keyword expansion automatically

### v20.44
- Update script now refreshes Sample_ collections on update
- Installer leaves user collections untouched

### v20.43
- Renamed all sample collections to Sample_ prefix
- AIDocumentChat keyword pre-filter to prevent hallucination

### v20.42
- AI Document Chat major fix: added missing `method: 'POST'` to Ollama fetch
- Removed silent fallback, removed chunk truncation
- topK increased from 3 to 10
- Header-aware chunking added
- Chunk size increased to 2000

### v20.41 and earlier
- Collection manifest system (collection.json)
- JSON conversion fixes
- Embedding improvements
- Breadcrumb logging
- Post-login redirect fix
