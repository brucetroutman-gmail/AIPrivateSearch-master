# AIPrivateSearch ToDo

**Version**: 22.61 | Active task tracking

The v21 and earlier list (including its full Recently Completed history and the Lightweight
Entity Graph design notes) is archived at `archive/sys-aips-todo-v21.md`.

---

## Touch-ups (owner notes)on todo.


None open.

---

## Search and retrieval quality

- [ ] **Q-02 Benchmark scorer.** The scorer is now `granite4.2:3b`, which is not a search model, so it no longer
  scores its own answers. v22.16 fixed its free-text overruns (JSON output) and short-answer leniency. Still open:
  compare it with a larger judge on real Benchmark answers. Also capture real `prompt_eval_count` (deferred).
  Evidence from the D-001 Baseline run (v22.57, 14 tests x 3 models): M1 "Find patients with diabetes"
  gave 67/96/67 to three answers that all named both correct patients; M4 (hip vs knee treatment) gave
  67% to all three although gemma4:12b's answer was accurate and ministral-3:8b's invented facts
  (weekly vs bi-weekly therapy, a non-replacement patient). The 3B judge seems to follow length and
  format more than correctness. Possible fix (deferred by owner): expected key facts per Test
  Collections test, scored deterministically, with the judge kept for organization.
  Judge test on the dev Mac (14 saved answers): only `qwen3.5:9b` with a claim-check prompt ranked
  M4 and HR2 correctly (about 33 s per score); `llama3.1:8b` gave 100 to nearly everything; a stricter
  prompt did not help granite.
  Evidence from D-003 Baseline (v22.60, the L3 retrieval fix): L3 scored 67% for all three models,
  although gemma4:12b and ministral-3:8b listed all 12 estate planning documents (3 of each type) and
  qwen3.5:4b gave wrong counts (4/3/3/4) and no names. M3 "Find all patients with cancer" got the same
  10 chunks as D-002 and qwen3.5:4b wrote nearly the same answer, yet its score on the mini went
  96 → 67 (gemma 96 → 67 too). Re-scoring 10 saved L3/M3 answers with granite on the dev Mac: cold
  runs repeat exactly (a warm prompt cache shifts the probabilities slightly); 3 of 10 got a different
  score from the mini (L3 D-002 gemma 96 vs 67, with P(3) 0.52 and P(2) 0.47; M3 D-002 gemma 100 vs
  96; M3 D-003 qwen 100 vs 67). Against D-003's 15 L3 chunks every answer scored 2/2/2, including a
  fully correct written answer (an all-wrong one scored 1/1/1), whether the judge saw 12 or all 15
  chunks. v22.61 scores from expected grades (token probabilities), which fixes the swings (L3 gemma
  88%; the two M3 qwen answers 94% and 93%) but not the judge's weak discrimination.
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
- [ ] **Q-11 User ratings (thumbs up/down) as ground truth for answers.** Tabled by owner. Exists today:
  AI Document Chat answers only; ratings go to `/Users/Shared/AIPrivateSearch/logs/search-evaluations.jsonl`
  (query, collection, model, settings; not the answer) and nothing reads them except the unused
  `GET /api/search-feedback/stats`; a failed save is ignored and still shows "thanks". Proposed: buttons on
  Hybrid Search answers too; store the rating on the search's `searches` row (and `searches-testresults`
  after transfer) instead of the log; show an error when the save fails; show user ratings next to the
  score on Analyze Documents; optionally buttons on Test Collections result rows. Use: measure how often
  the judge agrees with people (Q-02). It does not replace the automatic score (sparse, yes/no, needs a
  person who knows the documents).

---

## Watch (not reproduced; fix when seen again)

- [ ] **Q-01 Oversized chunks fail to embed.** Ollama returns `500 - input length exceeds context length`
  for chunks larger than `nomic-embed-text`'s 2048-token context. `unifiedEmbeddingService.mjs` has no
  oversized-chunk handling. Split oversized chunks before embedding and report a clear error.
- [ ] **Q-07 Long requests time out at 5 minutes.** A search or score taking over about 5 minutes fails with
  `fetch failed` / `Load failed` (HTTP client default timeout). Seen once in Benchmark All (llama3.1:8b,
  Federalist, 3m 53s, browser side); a 9,000-token scoring prompt took about 4 minutes on the dev Mac.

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
| v22.54 | Q-09 closed: each Mac's `recommender-<PcCode>.json` is moved to `backups/recommender-old` and every collection re-processed and re-benchmarked, so rankings start clean. Q-01 and Q-07 moved to Watch (not reproduced) |
| v22.51 | Closed T-02 (stale result cards: not reproducible, test D4 passed) and Q-10 (the `model-list.json` reader in `documentProcessor.mjs` sits only in the metadata-generation methods, which nothing calls: no route, page or other module; no runtime issue) |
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
