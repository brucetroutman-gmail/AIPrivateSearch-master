# AIPrivateSearch ToDo

**Version**: 22.23 | Active task tracking

The v21 and earlier list (including its full Recently Completed history and the Lightweight
Entity Graph design notes) is archived at `archive/sys-aips-todo-v21.md`.

---

## Touch-ups (owner notes)

- [ ] **T-01 PcCode tooltips not working.** The `.pc-tooltip` hover text on the test-analysis pages
  (`analyze-tests-nodocuments.html`, `analyze-tests-documents.html`, `tests-compare.html`) does not show.
- [ ] **T-02 Stale result cards.** If one run shows 3 answer cards and the next run returns 2, the
  third card from the earlier run is still shown.

---

## Search and retrieval quality

- [ ] **Q-01 Oversized chunks fail to embed.** Ollama returns `500 - input length exceeds context length`
  for chunks larger than `nomic-embed-text`'s 2048-token context. `unifiedEmbeddingService.mjs` has no
  oversized-chunk handling. Split oversized chunks before embedding and report a clear error.
- [ ] **Q-02 Benchmark scorer.** The scorer is now `granite4.2:3b`, which is not a search model, so it no longer
  scores its own answers. v22.16 fixed its free-text overruns (JSON output) and short-answer leniency. Still open:
  compare it with a larger judge on real Benchmark answers. Also capture real `prompt_eval_count` (deferred).
- [ ] **Q-03 Mixed collection profile.** `searchSettings.mjs` knows only structured and long-prose
  collections. Add a `mixed` profile (short chunks, analytical answers, e.g. Law-Office).
- [ ] **Q-04 topK formula.** Current: `min(30, max(10, ceil(n × 0.05 / 5) × 5))`. Re-check against the
  16384 context cap before changing (old proposal: logarithmic, up to 45).
- [ ] **Q-05 BM25 and LLM reranking experiment.** Hybrid Search reranks TF-IDF + semantic results but
  has no BM25 and no LLM reranker. Use Benchmark scores as the baseline; keep each change only if
  scores improve. (Replaces the old A-002 hand-rated baseline, which was never run.)
- [ ] **Q-06 Re-test two old retrieval problems, then close or keep.** (a) "Find all patients with cancer"
  on Sample_Medical-Practice missed P001 (osteosarcoma) and P007 (Ewing sarcoma). (b) Exhaustive-query
  detection was too broad. Both predate v21.57 chunk-level retrieval. The prompt is no longer in
  `user-prompts.json` (v22.21); type it in.
- [ ] **Q-07 Long requests time out at 5 minutes.** A search or score taking over about 5 minutes fails with
  `fetch failed` / `Load failed` (HTTP client default timeout). Seen once in Benchmark All (llama3.1:8b,
  Federalist, 3m 53s, browser side); a 9,000-token scoring prompt took about 4 minutes on the dev Mac.
- [ ] **Q-08 Collections that do not separate models.** Sample_My-Emails and Sample_My-Literature score
  nearly every model 67% on the generic prompts, so they add no ranking information. Find out why
  (retrieval, prompt fit, or scorer) or exclude them from Benchmark All.
- [ ] **Q-09 Mixed recommender history.** Each Mac's `recommender-<PcCode>.json` mixes authored-prompt
  runs, `gemma4:12b`-scorer runs and pre-v22.16 inflated scores. Decide whether to back up, delete and
  re-benchmark for clean rankings.
- [ ] **Q-10 Dead metadata code?** `documentProcessor.mjs` `getMetadataModel()` reads
  `config/model-list.json`, which does not exist (the file is `models-list.json`). Check whether it is
  used; remove it or fix the path.

---

## Kept as is (owner decision)

| ID | Item | Note |
|---|---|---|
| D-01 | Sample accounts with password `123` in `data/users.json` | Kept while testing. **Remove before customer release**, together with the copy step in `start.sh` and the installer |
| D-02 | Transfer to Test Results visible to the tester account | It deletes rows from `searches` after copying |
| D-03 | Tester machines count as devices on bonnie's licence | custmgr `register-device` does not enforce the per-customer device limit |
| D-04 | Document links (`GET /api/documents/:collection/:filename[/view]`) need no session | Needed for links opened in a new tab; loopback only |
| D-05 | `POST /api/breadcrumbs/crumb` needs no login | Origin + CSRF checked; records events before login |
| D-06 | No MFA or password reset; CSRF tokens and login throttle are in memory | Revisit when a customer needs it |
| D-07 | 2 ESLint warnings in `security/eslint.security.config.mjs` | Harmless |

---

## Owner actions

- [x] Revoke the Gmail app password for `aiprivatesearch@gmail.com` (it was written into installs and DMGs before aiprivatesearchweb v1.85 and is still in that repo's history).
- [x] Optional: delete the unused `API_KEY`, `ADMIN_KEY`, `NODE_ENV` and `EMAIL_*` lines from `.env-aips` on existing installs.

---

## Future

- Simple chat page (no collections, all models) with conversation memory — started and paused in v21.99
- Search analytics view built on the search log and feedback file (`logs/search-evaluations.jsonl`)
- Per-collection embedding model selection
- A/B interface for parameter tuning
- Search history and saved searches
- Bulk document upload with progress
- Admin usage dashboard
- Mobile-responsive layout
- Lightweight entity graph for structured collections (design in `archive/sys-aips-todo-v21.md`; prerequisite Q-05)

---

## Recently completed (v22.x)

| Version | Change |
|---|---|
| v22.07 | Removed unused `index-cards.db` files, `test-collection` and the unused `.env-aips` settings; archived finished plans, reviews and test results; new v22 todo and test plan |
| v22.06 | Deleted the obsolete `security-fixes.mjs`; fixed the `security-check` npm script |
| v22.05 | Removed the unused Multi-Mode Search page |
| v22.04 | Removed Document Index Cards; classic Search refuses to run without loaded settings; deleted a broken dev script |
| v22.03 | Fixed the blank page after login/logout (no `index.html` double redirect) |
| v22.02 | Session auth, CSRF and origin checks on every API call with no `NODE_ENV` bypass; login throttle; licence checker reports an unreachable server honestly |
| v22.01 | Fixed bulk Process All; system documentation brought up to date |
| v22.00 | Tester account decided at login (`adm-prem-test@a.com` on bonnie-licensed machines) |
| aiprivatesearchweb v1.85 | Launcher waits for servers; installer writes no API keys or email credentials |

See `sys-aips-changelog.md` for full detail.
