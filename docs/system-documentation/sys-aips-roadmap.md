# AIPrivateSearch Product Roadmap

**Version**: 22.02 | **Last Updated**: v22.02

---

## Vision

AIPrivateSearch becomes the standard tool for private AI document search in regulated industries — medical, legal, and professional services — where data privacy is non-negotiable.

---

## Current State (v22.02)

✅ 7 search methods (exact + AI); Hybrid Search is chunk-level and acts as a RAG method
✅ Focused pages: Exact Search, AI Search (Models checkbox list, recommender, Query Intelligence)
✅ AI scoring with weighted percentage
✅ Document collections with processing, embedding, per-collection Benchmark and Bulk Operations
✅ Model/PC-aware recommender (machine-local store)
✅ Role-based access control (tier + role), session authentication, scrypt password hashing, no default admin
✅ Loopback-only listeners; admin System Logs tab
✅ Session, origin and CSRF checks on API routes; no `NODE_ENV` bypasses; per-email login throttle
✅ Remote MySQL DB optional (test-harness pages, tester account only)
✅ Remote Mac deployment via `aiprivatesearch.app`
✅ Multi-app suite (search, custmgr, web)

---

## Near-Term (v22.x) — Open Items

### Security
- Sample accounts in `data/users.json` (password `123`) are kept while testing; remove before release to customers
- Document view/raw GET routes and `POST /api/breadcrumbs/crumb` have no session check (loopback only)
- No MFA or password reset; CSRF and login-throttle state is in memory
- Dev script `test-query-intelligence.mjs` needs a session and CSRF token
- Transfer to Test Results is visible to the tester account (it deletes rows from `searches` after copying)
- 2 harmless ESLint warnings in `security/eslint.security.config.mjs`

### Search and Benchmark Quality
- Classic `search.js` still has hardcoded parameter fallbacks
- `ai-search` Auto/Advanced toggle is still present (decide whether to remove, as on the classic Search page in v21.99)
- Real `prompt_eval_count` capture (deferred)
- Cross-scorer for the benchmark (scorer `gemma4` currently scores its own answers)
- Fix Smart Search to return only matches (2-006)
- Consistent "View Document" links across all search types (2-007)
- User prompts by source type, collection, and search type (2-019, 2-020, 2-021)
- Test multi prompts and ASCII/Unicode character handling (2-005)

### Installer and Licensing
- Installer (`aiprivatesearchweb`): launcher wait-for-servers change in `installer/build-start-app.sh` is not yet committed/released; DMG rebuild needed
- custmgr `register-device` does not enforce the per-customer device limit; tester machines count as devices on bonnie's licence

### Documentation
- Stale historical docs in `docs/system-documentation` (e.g. `aips-test-query-intell-mac-mini-remote.md` describes v21.40 "DB required") are candidates for archive

### RAG Upgrade (2-045)
Hybrid retrieval (semantic + keyword) is done. Remaining:
- Cross-encoder reranking
- Confidence scoring for production reliability

---

## Medium-Term (v23.x)

### User Experience
- Mobile-responsive design (2-013)
- Search history and saved searches (2-016)
- Bulk document upload with progress indicators (2-017)
- Keyboard shortcuts for power users (2-014)
- User onboarding tutorial/wizard (2-015)
- Search result export — PDF/CSV (2-026)

### Analytics & Monitoring
- Admin dashboard with usage analytics (2-024)
- Privacy-compliant usage telemetry (2-025)
- Backup/restore for user data and collections (2-027)

### Performance
- Search result caching (2-022)
- DocumentSearch performance optimization with testCodes (2-008)

---

## Long-Term

### Enterprise Features
- Multi-user collaboration on collections
- EHR and practice management system integrations
- Advanced audit trails and compliance reporting
- HIPAA certification documentation

### Platform Expansion
- Windows support
- Linux support
- Cloud-hybrid option (local processing, cloud sync for settings/metadata only)

### Business
- Partner program for medical/legal resellers (2-039)
- Case studies for medical practices and law firms (2-040)
- Competitive analysis and positioning (2-038)
- Professional product screenshots and demo videos (2-029)

---

## Completed Milestones

| Version | Key Achievement |
|---------|----------------|
| v22.02 | Security fixes: no `NODE_ENV` bypasses, origin + CSRF on every `/api` request, session auth on previously open routes, login throttle |
| v22.00 | Tester access decided at login from the tester email; no `TESTER_*` settings |
| v21.99 | Search page drops Auto/Advanced toggle |
| v21.93 | Tester login and `/api/database/*` require a valid device licence |
| v21.89 | Admin System Logs tab |
| v21.88 | Loopback-only listeners |
| v21.87 | Salted scrypt password hashing |
| v21.86 | Licence activation asks for admin password; no default admin |
| v21.84 | Silent fallbacks replaced with hard errors |
| v21.81 | Collections Bulk Operations |
| v21.80 | Benchmark results become collection search defaults |
| v21.70 | AI Search Models checkbox list |
| v21.65 | Remote DB optional |
| v21.60 | Model/PC-aware recommender |
| v21.57 | Chunk-level hybrid retrieval |
| v21.41 | PDF extraction via `unpdf`, fail-hard document processing |
| v21.39 | Query Intelligence Layer |
| v20.22 | Unified footer, version display on all pages |
| v20.21 | Menu fix — inline style approach, exact/ai search pages working |
| v20.20 | Exact Search + AI Search focused pages |
| v20.18 | Line Search scoring improvements |
| v20.16 | Unified highlighting, always-on wildcards, show-first-5 results |
| v20.15 | Device registration fix, document viewer highlighting |
| v20.13 | Full automated installer (Node, Ollama, Chrome, models) |
| v20.05 | Public IP collection during device registration |
| v20.02 | Fast device identification (PC code from serial number) |
| v20.00 | Session timeout fix, stable authentication |
| v19.95 | Device-based licensing (replaced JWT) |
| v19.88 | Role-based access control, user management |

---

## Prioritization Principles

1. **Stability first** — fix known issues before adding features
2. **Search quality** — improvements to core search accuracy have highest ROI
3. **User experience** — reduce friction for non-technical users
4. **Business enablement** — features that support sales and customer retention
5. **Platform expansion** — only after core is solid
