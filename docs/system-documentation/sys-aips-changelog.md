# AIPrivateSearch Changelog

All notable changes to this project are documented here.
Format: `vMAJOR.MINOR: Description`

---

## v22.61 (current)
- Scoring: the weighted percentage now uses each criterion's expected grade, 1·P(1) + 2·P(2) + 3·P(3), from the judge's token probabilities (Ollama `logprobs`, 0.12.11 or later), instead of its single most likely grade. With whole grades a near tie moved the total by 29 points (96% ↔ 67%): re-scoring saved answers on the dev Mac, L3 gemma4:12b (D-002) gave 96% there and 67% on the mini (P(3) 0.52, P(2) 0.47), expected 88%; two near-identical M3 qwen3.5:4b answers got 96% and 67% on the mini, expected 94% and 93%. Same cost (one judge call). The whole grades are still saved in AccurateScore/RelevantScore/OrganizedScore; Test Collections shows the expected grades (e.g. `88% (A:2.51 R:3 O:2.09)`). A reply without token probabilities is a scoring error. This steadies scores; it does not make granite4.2:3b better at telling correct from wrong answers (todo Q-02). Scores saved before v22.61 are not comparable one-to-one: re-run a set to compare

## v22.60
- Hybrid Search and AI Document Chat: a collection-wide question now gets one chunk from every document, not only `topK` chunks, and its context is raised to 12288 or 16384 when that is what the chunks need (never lowered; other questions keep the collection's context, so their memory use and results do not change). If even 16384 is too small, as many documents as fit are sent. Before, L3 sent 10 of the 15 Sample_Law-Office documents (topK 10), so Michael Chen's trust, two DPOAs and two living wills had no excerpt. With the answer model stubbed: L3 now sends 15 chunks from 15 documents at context 12288; FD3 11 of 11 documents (was 10) at 8192; M5, HR3, M1 and HR2 are unchanged. The budget assumes 3.3 characters per token (measured on the L3 prompt: mistral:7b 3.33, gemma4:12b 3.70, granite4.2:3b 3.87), 400 tokens for the instructions and the answer's token limit. Saved results keep the collection's context in ModelContextSize; the context actually loaded is in LoadedContext. Memory on the 16 GB mini: gemma4:12b used about 8,030 MB at 8192 and 8,400 MB at 12288 in D-002

## v22.59
- Hybrid Search and AI Document Chat: when the prompt lists the collection's document titles (questions about the documents themselves, v22.58), the answer instructions now say to count, list or name documents from the titles, not the excerpts. In D-002 all three models had the 15 titles but counted only the 10 excerpts for L3 (gemma4:12b: 3 wills, 2 trusts, 2 living wills, 1 DPOA; the collection has 3 of each of 4 types). Among the 14 Test Collections questions only L3 gets the title list, so only its prompt changes. Collections with more than 100 documents get a count per file type instead of titles, and no extra instruction

## v22.58
- Hybrid Search and AI Document Chat: better coverage for collection-wide questions. L3 ("What are the most common types of estate planning documents in this collection?") got chunks from only 7 of the 15 Sample_Law-Office documents: two files took several of the 10 slots, and AI Document Chat's keyword filter dropped documents that did not contain the query words, so answers missed the DPOAs, Living Wills and Michael Chen's trust. Three changes, in `lib/search/collectionScope.mjs`: (1) a collection-wide question (phrases such as "this collection", "these documents", "across", "most common", "types of", "overview", "summarize", "main topics") gets its chunks coverage-first, each document's best chunk before any second chunk; (2) when it also asks about the documents themselves (types, a list, a count), the prompt lists the collection's document titles (up to 100), labelled as titles only; (3) AI Document Chat no longer drops a document with no keyword match: its best chunk follows the keyword matches. Checked by which documents reach the model for the 14 Test Collections questions: L3 7→10 documents, FD3 9→11, HR3 6→10, M5 same documents with different chunks; M1–M4, L1, L2, FD1, FD2, HR1 and HR2 unchanged. Detection uses phrase patterns, not the query-type classifier, because the classifier mislabels some questions and Advanced mode does not use it

## v22.57
- Fixed the short-answer guard penalising correct short fact answers. HR1 ("When does Michael Johnson's CDL expire?") gave gemma4:12b and qwen3.5:4b 38% for correct answers ("… expires on 2026-03-20 (Source 2)") only because they were under 15 words. A short answer is now clamped only when it gives no specific detail from the sources (a number, date or name that is not in the question and appears in the retrieved chunks). Checked on 8 cases: the two HR1 answers and "Edie Duk is the executor." keep their score; "Love and war.", "Yes.", "… expires soon." and an invented date are still clamped. Results saved before v22.57 keep their old scores: re-run a test (or the whole set) to re-score it

## v22.56
- Collections page: while Process All, Benchmark All or Process AND Benchmark All runs, every control on the page is disabled and greyed out (the three bulk buttons, Create Collection and its name field, and each collection's Edit), the running button reads "⏳ … running…", and leaving or reloading the page asks first (that would stop the run). The buttons are re-enabled even when a run fails part-way (before, an unexpected error left them disabled until reload). Before, only the three bulk buttons were disabled and their colour did not change

## v22.55
- Test Collections: added Sample_Family-Documents (FD1, FD2 fact; FD3 analysis) and Sample_Human-Resources (HR1, HR2 fact; HR3 analysis), with answers in the sample documents (life-insurance beneficiaries and shares, auto-policy deductibles, the family's insurance policies; Michael Johnson's CDL expiry, the 14-Hour Rule violations, the drivers' safety and compliance records). Test codes `t2371{1-3}14321` and `t2571{1-3}14321` (collection 3 and 5, temperature 0.1, context 8192, tokens 1024, topK 10, scored); each run still uses the collection's own search settings. The new tests are also listed on Compare, Compare (zoom) and Result Analyst. M5 (Medical summary) is now labelled `analysis` instead of `creative`, so all summary tests share one type

## v22.54
- Collection editor: removed the handling of `META_` metadata files and `*_Collection.md` summary files (their grouping in the document list, the "-" placeholders, and the META exclusions in Embed and Remove Embeds). The code that made them was removed in v22.52 and none are left in the sample collections. On an installed Mac, `find /Users/Shared/AIPrivateSearch/sources -name 'META_*' -delete` removes any old ones

## v22.53
- Removed the unused `DocumentProcessor.convertCollectionFiles()` (nothing called it; Convert Source Files uses `convertToMarkdown()` per file in `routes/documents.mjs`), with the `supportedFormats` list and imports only it used. All 49 sample source files still convert to identical Markdown

## v22.52
- Removed the unused document-metadata code from `documentProcessor.mjs` (about 650 lines: the metadata model lookup that read a non-existent `config/model-list.json`, document-type patterns, DocID stamping, per-document and per-collection metadata generation with Ollama, META_ file parsing and the meta-prompt store). Nothing called it: no route, page or other module. Removed `config/meta-prompts.json`, which only that code used (Update does not delete it from installed Macs). Document conversion is unchanged: all 49 sample source files convert to identical Markdown before and after. Still in place: stripping of existing `DocID:` headers, and the collection editor's grouping of any old `META_` files

## v22.51
- Removed the Email (E1–E4) and Federalist (F1–F3) test lists from Compare, Compare (zoom) and Result Analyst; those sample collections were removed in v22.27 and v22.28. The Legal and Medical lists stay

## v22.50
- Fixed the PcCode tooltips on Analyze Documents, Analyze No Documents and Compare (touch-up T-01). The CSS-only tooltip sat inside a scrolling table container and under a sticky table header, so it was clipped or hidden. It is now one fixed-position box on the page (`shared/utils/pcTooltip.js`), shown on hover or keyboard focus, kept inside the window and shown below the PcCode when there is no room above. PcCodes are dotted-underlined and focusable. A run with no stored PC details says "No PC details recorded"
- Compare: when an answer had no PcCode, its model name lost the tag style; fixed

## v22.49
- AI Search and Exact Search now write Search Logs entries, like Benchmark and Test Collections runs (`POST /api/search`) already did. Each Line, Document, Smart, Hybrid and AI Document Chat request records: origin (`ai-search` or `exact-search`), search type, collection, query, user, model and settings (AI methods), result count, duration, the score when Score answers is on, and the answer text (RAG methods) or the first three result excerpts. A failed search is logged with its error, and the View Logs Status column shows it. Logging never fails a search. New log fields: `origin`, `error`

## v22.48
- Transfer to Test Results no longer copies `searches`.id: it copies every other column (read from the schema) and `searches-testresults` gives each row its own AUTO_INCREMENT id. The two tables' ids are independent, so `searches` can be emptied with TRUNCATE and restart at id 1 without a later transfer colliding with ids already in `searches-testresults`. The transfer stops with a clear error if `searches-testresults`.id is not AUTO_INCREMENT (`tools/sql/04-testresults-own-ids.sql` renumbers its rows and makes `id` an AUTO_INCREMENT primary key) or if `searches-testresults` lacks a column that `searches` has (instead of dropping it)
- `tools/sql/02-delete-all-searches.sql` now uses TRUNCATE (id restarts at 1; backup first, cannot be rolled back)

## v22.47
- Test Category defaults changed to match the renamed results: `ND-001 Baseline-Small Models` (Test-n-Save) and `D-001 Baseline-Small Models` (Test Collections). `tools/sql/01-rename-testresults-categories.sql` renames the old categories in `searches-testresults` to the same names. A value already remembered in the browser is kept; edit the field once to switch

## v22.46
- Test-n-Save and Test Collections have a **Test Category** field above Execute. Every saved run gets that category (Transfer and the Analyze pages filter on it). Defaults: `ND-001 Baseline` (Test-n-Save, was the card title "Performance Tests Local Model Only") and `D-001 Baseline` (Test Collections, was the fixed "A-002 Baseline"). The last value used is remembered per page; an empty field stops the run with a message. Test Collections descriptions no longer start with "A002-". Results already saved keep their old category names

## v22.45
- Transfer to Test Results now asks before it runs. A new `GET /api/database/transfer-preview` (tester only) counts the runs in `searches` for the chosen category and PcCode and the results already in `searches-testresults`; the page shows "This DELETES the N result(s) already in Test Results …, then moves M run(s) … This cannot be undone. Continue?" and does nothing on Cancel. With nothing to move it says so instead of transferring
- Analyze No Documents: added a **Test Category** filter, as on Analyze Documents

## v22.44
- Added `tools/recommender-scores.mjs [collection]`: prints the recommender scores for one collection (runs, average, and the stored context/topK/temperature/tokens). Test plan D6 uses it instead of a long `node -e` command that broke when pasted into Terminal

## v22.43
- Fixed AI Document Chat answering "requires embeddings to be created" for a collection that has them (test D6 on the mini: Hybrid Search and AI Document Chat run together on Sample_Law-Office, both models). Cause: each search method has its own copy of the collection's `embeddings.db`. Loading it while the other method was saving it could read a partial file, and the loader then silently started an EMPTY database (sql.js accepts an empty buffer), found no chunks, and every search also re-saved its in-memory copy over the file. Reproduced on the dev Mac: 3 of 12 concurrent runs got 0 results; after the fix 0 of 30
- Fixes: a missing file is the only case that starts a new database (an empty or corrupt file is an error naming the file); loads of the same collection are shared; saves are queued and written through a temp file renamed over the database; searches no longer re-save the file when the tables already exist; a failed embedding search now fails with its reason instead of returning "no results" (so "requires embeddings" now means there are really no embeddings)
- **If a collection's embeddings were overwritten before this fix**, its database on disk is empty: after updating, check **View Embeds** on each collection and run **Process Source Files** on any that show 0 chunks

## v22.42
- No searches without documents. Removed the classic **Search** page (`search.html`, `search.js`), its menu item, its Guides link, the **Source Type** list, and the config files only it used (`search-types.json`, `show-hide.json`, `source-types.json`; Update does not delete them from installed Macs). `POST /api/search` now requires a `collection` (`400` otherwise; `sourceType` is no longer sent and is recorded as "Local Documents Only"). The client `search()` function lost its `sourceType` and `addMetaPrompt` parameters, so the Benchmark, Bulk Benchmark and Test Collections calls were updated
- The Test-n-Save and Result Analyst pages need a plain model answer, so they now call a new tester-only route, `POST /api/tester-model` (session, CSRF and the tester licence check apply; recorded as "Local Model Only"). Nobody else can ask the model without documents. Test-n-Save only runs test codes whose source type is "Local Model Only" and says so for others
- Not touched: the page styles that were only for `search.html` stay in `styles.css` (other pages share the `.page-content` rules), and the TestCode layouts keep their positions

## v22.41
- The **Search** (classic page) item is hidden from the main menu for every account: `.menu-search-classic` is removed from the `cssShow` lists in `config/tier-access.json`. The page itself still works at `search.html` (and Local Model Only searches, Generate scores and the Search page's logs are unchanged), so this is reversible by adding `.menu-search-classic` back to those lists. Decision pending: whether the app should allow searches without documents at all

## v22.40
- Fixed the Result Analyst page (Test menu → Analyze): its peer-review and chairman steps called `/api/search/ai-direct`, a route that never existed (since the page was added in v21.34), so they could not work. They now call `POST /api/search` with the plain-model path (Local Model Only, no query rewriting, no scoring; context 8192, up to 2048 tokens). A failed or empty model answer now shows "Failed: <reason>" in the progress text instead of leaving it stuck. Not run on a Mac yet

## v22.39
- Removed the AI Direct search method (it asked the model about the first 800 characters of every file, decided matches by keyword, cost one model call per file, and could not be scored). Removed: `AIDirectSearch.mjs`, `aiDirectCommon.js`, the `POST /api/multi-search/ai-direct` route, its column on AI Search, its entries on the Search page, `search-types.json`, `show-hide.json`, the logs filter and the guide link. The app now has 5 search methods (Line, Document, Smart, Hybrid, AI Document Chat). TestCode position 6 (search type) is unused but not renumbered, so older test codes keep their meaning; a code that uses it fails with a clear error. Old search logs that mention `ai-direct` stay readable

## v22.38
- Test Collections page: every selected run is listed as soon as you press Execute (⏸ waiting). The current run shows its number, test, model, the step (loading the collection settings, searching and scoring, saving to the database) and a live seconds counter, in its row and in the progress box. A finished run's row is replaced by its result (score, time, database status), as before

## v22.37
- The message shown to non-tester accounts on a Test page no longer names the tester email: "The Test pages are only available when logged in as the tester account."

## v22.36
- Test pages are now refused up front for everyone but the tester account. Test plan C3 failed on v22.35: logged in as an admin, `test-nodocuments.html` opened by its address let a test run and failed only at the database save. Now any Test page (Run, Analyze, Transfer, Error Log) opened by its address shows "The Test pages are only available when logged in as the tester account" and returns to the home page, and the Execute buttons on Test-n-Save and Test Collections refuse to run. The database routes were already tester-only on the server. The checks in the page use the login's tester flag, so they are a convenience, not a security boundary

## v22.35
- Test-n-Save page: under **Test Results**, every selected run is listed as soon as you press Execute (⏸ waiting) and updates as it goes: ⏳ run number, test code, model, the current step (searching, scoring, saving to the database) and a live seconds counter, then ✅ with the database ID, ✅ with the save error, or ❌ with the error. The full summary replaces the list when all runs finish

## v22.34
- Tester account: when `.env-aips-db` is missing or incomplete, every Test menu item (and any Test page opened directly) stops at once with a message to add the file, instead of failing after a long test run. The check is the new `GET /api/database/status` (tester session only; it never returns the values). The message is a dialog that stays until dismissed (`secureNotice` in `shared/common.js`). Other accounts are not affected

## v22.33
- Removed `config/model-tests.json`. Only the Test-n-Save page (`test-nodocuments.html`) used it, and it now lists its four tests (t1112310, t1112311, t1543311, t1553411) in the page itself. Update does not delete the file from installed Macs; it is harmless and can be removed from `/Users/Shared/AIPrivateSearch/config/`

## v22.32
- Test-n-Save page (`test-nodocuments.html`): removed the disabled "Performance Tests - Local Docs Only (Coming Soon)" card (`performance_tests_docs` in `model-tests.json`, tests t2112310 to t2553411). The Test Collections page replaces it. The "Performance Tests Local Model Only" card stays

## v22.31
- Simplified the v22.30 design: the remote test DB settings are now read directly from `/Users/Shared/AIPrivateSearch/.env-aips-db` and nowhere else. The app no longer copies them into `.env-aips` at tester login or removes them at other logins; `DB_*` lines in `.env-aips` or the environment are ignored (remove old ones). The file is re-read on each use while it is missing, so a tester can add it without a restart. A missing or incomplete file gives `Database not configured: add the .env-aips-db file you were given to /Users/Shared/AIPrivateSearch/ ...`. Checked on this Mac with the real file: absent, incomplete, then restored without a restart
- `test-db-connection.mjs` reads `.env-aips-db`

## v22.30
- The remote test database settings now follow the login. Logging in as `adm-prem-test@a.com` adds the five `DB_*` lines to `.env-aips` from `/Users/Shared/AIPrivateSearch/.env-aips-db` (a file you hand to each tester; added to `.gitignore`); any other login removes them, unless a tester session is still active. The settings are never removed unless `.env-aips-db` exists and is complete. The running server is updated at once (no restart). Both files are written with mode 600
- `tools/testdb.sh` removed (its "off" would be undone at the next tester login). The `Database not configured` message now says to add `.env-aips-db`
- Checked with 17 unit cases on temporary files (enable, repeat, other login with and without a tester session, missing or incomplete `.env-aips-db`, special characters in values, 4 logins at once); not yet run on a Mac with the real login

## v22.29
- Fixed the shipped `Sample_USA-History` collection: `The US Constitution.md` and `The Articles of Confederation.md` contained only `Error extracting PDF content … pdftotext: command not found` (left by an old converter), so the collection's 7 chunks were mostly error text. They now hold the real text (Constitution 48,751 characters, Articles 20,360), taken with the rebuilt `embeddings.db` (46 chunks) and `collection.json` search settings (topK 10, temperature 0.3, context 8192, tokens 2048) from the test mini. A search of the whole sample set found no other file with that error text. Fresh installs now start with correct USA-History data; on installed Macs, Update does not replace an existing collection, so run **Process Source Files** on it if its chunk count is still 7

## v22.28
- Removed the `Sample_Federalist-Papers` sample collection (files, `user-prompts.json` entry, and the Federalist group on the Test Collections page). New installs get six sample collections; Update does not delete it from installed Macs (use **Remove Collection**). TestCode collection index 4 still names it, so a TestCode that uses it fails with a clear error

## v22.27
- Removed the `Sample_My-Emails` and `Sample_My-Literature` sample collections (files, `user-prompts.json` and `meta-prompts.json` entries, and the Emails group on the Test Collections page). Almost every model scored 67% on them, so they did not help rank models. New installs get seven sample collections; Update does not delete them from installed Macs (use **Remove Collection**). TestCode collection indexes 8 and 9 still name them, so a TestCode that uses them fails with a clear error

## v22.26
- The scorer now runs at temperature 0 with a fixed seed (42). Test on `granite4.2:3b`, 5 answers × 5 runs: before (temperature 0.1) one good answer scored 96 or 100 on repeat runs; after, all 25 runs repeated exactly. `ScoringService.score()` no longer takes a temperature argument
- Checked and not adopted: the `search_document:` / `search_query:` prefixes for `nomic-embed-text`. On 32 questions over 3 collections the right document ranked first for 30 with and without them (reciprocal rank 0.964 vs 0.969), too little to justify re-embedding every collection and invalidating stored scores

## v22.25
- Fixed AI Search refusing to search with "Search settings are not loaded. Reload the page." Likely cause: a collection's computed settings (for example Top K 12, Tokens 1024, Context 32768) are saved in the browser and are not in the fixed Top K / Tokens / Context lists. On the next page load the saved value matched no `<option>` and blanked the list. The saved value is now added as an option first. The message now names the empty lists. Not reproduced on the dev box (no browser run); confirm on the mini

## v22.24
- Removed every per-result relevance / match / similarity percentage from the search pages: the percentage badge on result cards (Line, Document, Smart, AI Direct), "NN% match" in Smart Search, the "Hybrid Score / Keyword / Semantic" lines in Hybrid Search excerpts, the fake default of 0.5 on results with no score, and the "Relevance Score" column of the Exact Search table. These numbers were keyword or embedding measures (or fixed constants), not judged quality. The scores kept are the scoring-process results (Accuracy, Relevance, Organization criteria and the weighted total). The internal numbers are still used to rank results, and the API still returns `score` on each result; the pages no longer display it. The Test Search tool in the collection editor, the sentence-transformers test page and the test-analysis pages still show similarity values, as diagnostics

## v22.23
- AI Search Performance Comparison: the "Relevance Score" column is now **Score** and shows the scoring-process result (for example 96%) for answers scored with **Score answers**, "—" when not scored, and "Error" (reason on hover) when scoring failed. The old value was an average of per-result relevance numbers, a fixed 0.8 for Hybrid Search and AI Document Chat

## v22.22
- Removed the `Sample_DocType-Test` sample collection (its files and its `user-prompts.json` entry). New installs get nine sample collections. Update does not delete sample collections on installed Macs: remove it with **Remove Collection** in the collection editor. TestCode collection index 2 still names it, so a TestCode using it now fails with a clear error

## v22.21
- Search models reduced to the best 3 from Benchmark All on 10 collections (279 scored runs): `ministral-3:8b` (avg 93%), `gemma4:12b` (86%), `qwen3.5:4b` (82%). Removed `qwen3.5:9b` (84%), `gemma4:e4b` (78%), `mistral:7b` (75%), `llama3.1:8b` (75%). Update does not delete them from Ollama; run `ollama rm <model>` to free disk
- The recommender now ranks only search models listed in `models-list.json`, so a removed model gets no star even while it is still installed. Its old scores stay in the store
- Generic prompts reduced to 3 ("Compare and contrast …" removed): main topics, key facts, summary. They are now every sample collection's user prompts in `user-prompts.json` (the previous collection-specific prompts were removed), and the User Prompts dropdown on AI Search and Search offers them for any collection with no prompts of its own

## v22.20
- Added three search models to `models-list.json` to compare with their larger or older pair: `gemma4:e4b` (6.6 GB) vs `gemma4:12b`, `ministral-3:8b` (6.0 GB) vs `mistral:7b`, `qwen3.5:4b` (3.3 GB) vs `qwen3.5:9b`. Update pulls them (about 16 GB); run Benchmark All so they get scores. Benchmark now runs 7 search models, so it takes about 75% longer than with 4

## v22.19
- Elapsed times in the logs: each Benchmark run, the Benchmark total (editor and Bulk Operations), Convert Source Files, each embedded file in Process All, each collection's process / benchmark step, and the total for Process All, Benchmark All and Process AND Benchmark All

## v22.18
- Collection editor: **Run Benchmark** is always shown, including on a benchmarked collection, so it can be re-benchmarked

## v22.17
- Fixed Benchmark runs failing with `not scored: request (8779 tokens) exceeds the available context size (8192 tokens)`: the scorer's context was fixed at 8192, but 12 source chunks plus a long answer can be larger. It is now the smallest of 8192 / 16384 / 32768 that holds the prompt; larger than that is a clear scoring error. Checked with a 9,071-token prompt: scored at 16384

## v22.16
- Scorer replies are now forced into JSON (`{"accuracy","relevance","organization"}`, each 1-3) with Ollama structured output. Before, `granite4.2:3b` often wrote explanations past its token limit, so wrong answers came back unscored and dropped out of the averages. A reply that is not valid JSON is a scoring error with the reason, never a guessed score
- The prompt's "under 15 words = Accuracy 1, Relevance 1" rule is now enforced in code (the judge gave "Love and war." 100%)
- Benchmark and Benchmark All count an unscored run as a failed run (✗ with the reason), do not record it, and include it in the stop after 3 failures in a row
- Test on 8 fixed answers × 3 runs with `granite4.2:3b`: before, 6 of 24 runs were unscored and partial or 3-word answers got 100%; after, all 24 scored, good answers 96-100%, partial answers 67%, wrong or invented answers 33%, the 3-word answer 38%, about 2-5 s each

## v22.15
- The repo `models-list.json` template now matches the live config: `gemma4:12b` is a search model only and `granite4.2:3b` is the only score model, so Install and Update no longer add `gemma4:12b` back as a scorer. Docs updated to match

## v22.14
- Fixed the real cause of "No JSON object found in response from granite4.2:3b (got: empty reply)": `granite4.2:3b` is a thinking model and spent all 300 tokens reasoning. The classifier now sends `think: false` (as the search and scoring calls already did). An empty reply that hit the token limit now says so

## v22.13
- Fixed Benchmark failing with "Query analysis parse failed: No JSON object found in response" when `granite4.2:3b` classified a query: the classifier call now asks Ollama for JSON-only output, and a parse failure now shows what the model actually returned

## v22.12
- Benchmark (collection editor, Benchmark All, Process AND Benchmark All) always uses the same 4 generic prompts. Authored prompts no longer affect it. Scores already stored from authored prompts stay in the averages
- AI Search has a **Score answers** toggle and score-model list. When on, Hybrid Search and AI Document Chat answers are scored and the score is added to the collection's model ranking (the response shows "Score: NN%" or the scoring error). AI Direct is not scored. Scored AI Search runs do not change the collection's stored settings; only Benchmark does
- The editor shows "benchmarked" only when benchmark settings exist, so scored AI Search runs alone do not hide **Run Benchmark**

## v22.11
- The query classifier (Query Intelligence Layer) no longer has a hardcoded model. It uses the first `analysis` entry in `models-list.json`, now `granite4.2:3b`; `gemma2:2b` is no longer used anywhere. No entry gives a clear error instead of a default
- The classifier's answer is now matched without regard to case or spaces; any other type or quality value is an error instead of silently becoming `analysis` / `good`
- The classifier's quality with `granite4.2:3b` is not yet compared with the old `gemma2:2b`: check Auto mode picks sensible methods

## v22.10
- Fixed Benchmark / Benchmark All failing on installs without `gemma2:2b` (`Query Intelligence Layer failed … model 'gemma2:2b' not found`): added `gemma2:2b` to `models-list.json` as category `analysis` so Install and Update pull it; the error now says which model is missing and how to install it
- Benchmark and Benchmark All stop after 3 failed runs in a row instead of repeating the same failure for every run and collection (this also stopped the HTTP 429 "Too many requests" that the failure flood caused on `POST /api/search`). A collection that records nothing is shown as failed, and Benchmark All stops at it

## v22.09
- Added `granite4.2:3b` as a second scoring model in `models-list.json` (after `gemma4:12b`, which stays the default scorer for Process/Benchmark All). Its judging quality is not yet compared with `gemma4:12b`

## v22.08
- Removed the `test-collection` sample folder (repo and the dev machine's live sources)
- New v22 todo (`sys-aips-todo.md`); the v21 list is archived as `archive/sys-aips-todo-v21.md`
- New regression test plan `docs/aips-Test-plan-v22.md` (install, login and security, tester, search pages, collections, logs)

## v22.07
- Removed the 8 unused sample `index-cards.db` files (repo and the live sources folder on the dev machine)
- `.env-aips` no longer carries `NODE_ENV`, `API_KEY`, `ADMIN_KEY` (nothing reads them): removed from `start.sh`, `server/s01_server-first-app/.env.example` and the installer templates; `server.mjs` stops at the first `.env-aips` it finds instead of keying on `API_KEY`
- Installer templates (aiprivatesearchweb) no longer write the unused `EMAIL_*` settings, which included a Gmail app password
- Finished plans, specs, reviews, test results and the old tester guide moved to `docs/system-documentation/archive/`

## v22.06
- Deleted `security/security-fixes.mjs` and the `npm run security-fix` script: an obsolete one-off that would overwrite `lib/utils/secureFileOps.mjs` with an outdated allow-list and rewrite every `innerHTML =` in `shared/common.js` to `textContent`
- `npm run security-check` now points at `security/security-check.sh` (the old path did not exist)

## v22.05
- Removed the unused Multi-Mode Search page (`multi-mode-search.html` / `.js`); it had no menu entry, only a Guides link (also removed). AI Search and Exact Search cover the same methods
- Its page-only CSS (`.controls-container-mm`) removed; contributing guide's "Adding a New Search Method" steps now point at `search-types.json`, `searchManager.js`, `EXACT_METHODS` and `AI_METHODS`

## v22.04
- Document Index Cards removed entirely: the `document-index` search method and index-card creation, view, edit, export and remove. Removed server `lib/search/DocumentIndex.mjs`, `lib/nlp/NLPAnalytics.mjs`, the orchestrator method and wrappers, `POST /api/multi-search/document-index`, `-create`, `-create-single`, `-view`, `-update`, `-update-all`, `-status`, `-remove` and `cleanup-meta-files`, and the SetupGuidance helpers. Removed client `documentIndexSearchCommon.js` (script tags and call sites), the dead index-card code and editor modal in `collections-editor.html`, the Guides link and Videos demo card 05. The app has 6 search methods. `POST /api/search` with `searchType: "document-index"` now returns HTTP 500 "Unknown search method"
- Kept: the positional TestCode digit for document-index (other codes do not shift), the `doc-index-edit-only` CSS class (it wraps Collections editor buttons) and the sample `index-cards.db` files under `sources/` (unused)
- Multi-mode search page (`multi-mode-search.html`) fixed: it cleared a non-existent `document-index-container` and threw before every search
- Classic Search page (`search.js`): no hardcoded parameter fallbacks. If the temperature, context, tokens or topK lists do not load it shows "Search settings are not loaded. Reload the page." and does not search; a failed config list load shows an error; the stale `qwen2:0.5b` preselection is removed
- Dev script `test-query-intelligence.mjs` deleted (it stopped working in v22.02)
- Owner decision: AI Search keeps its Auto/Advanced toggle

## v22.03
- Login, "Go to Application" and the activation page now go to `./` instead of `index.html`; `serve` redirects `index.html` twice, which could leave a blank window (same cause as the v21.97 logo fix)
- Page-name checks normalise `serve`'s extensionless URLs (`/videos` → `videos.html`), so public pages are recognised as public

## v22.02
- Security: no `NODE_ENV` bypasses; `NODE_ENV` no longer affects auth or CSRF. `validateOrigin` runs on every `/api` request (`http://localhost` / `http://127.0.0.1` on the `app.json` ports; no `Origin` header allowed) and CSRF on every POST/PUT/PATCH/DELETE (tokens valid 1 hour, max 5000, not keyed by IP)
- API-key auth removed: `requireAuth` / `requireAdminAuth` require a login session (`requireAdminAuth` also admin role); `x-api-key`, `API_KEY`, `ADMIN_KEY` unused
- Session now required on multi-search, sentence-transformers, recommender, search-logs, error-log, documents (except the document GET/view links), breadcrumbs reads, test results. Admin required for `DELETE /api/error-log`, `DELETE /api/breadcrumbs`, `PUT /api/config/:filename`. `POST /api/config/subscription-tier` accepts only the caller's own tier
- Client: `apiConfig.js` wraps `fetch` to add `Authorization` and `X-CSRF-Token` (one retry on a CSRF 403); `license-activation.html` uses `window.API_BASE_URL`; activity log download in `options.html` uses fetch + blob
- Sessions: idle timeout (extended to a full timeout once less than half remains); session lookups no longer log emails or ids
- Login throttle: 5 failed logins per email in 15 minutes give HTTP 429 (in memory)
- Licence checker returns `{ valid: false, fallback: true, reason: 'Server not responding' }` and no longer caches it for 72 hours; no `localhost:3001` default
- System documentation updated to v22.02 (security, API, architecture, troubleshooting, deployment, licensing, todo, roadmap, executive summary)

## v22.01
- Fixed Bulk Operations "Process All Collections" and "Process AND Benchmark All Collections": the file list is manifest entries, not strings, so the first collection failed; bulk benchmark now uses the same settings precedence as the editor (benchmark-stored, then `searchSettings`); collection and file names are URL-encoded
- System documentation updated to v22.01 (architecture, API, deployment, troubleshooting, security, licensing, HIPAA, user guide, collections, scoring, search methods, executive summaries, roadmap, todo, contributing, README)

## v22.00
- Tester access is decided at login from the email `adm-prem-test@a.com`: that session acts as admin + premium with the Test menu and the remote test DB; no other session gets them. No `TESTER_*` settings, no stored flag, no startup step. The account is an ordinary user created once per machine in User Management. See `docs/aips-tester-setup.md`

## v21.91 – v21.99
- v21.99: Search page drops the Auto/Advanced mode toggle; the advanced controls are always shown and the selected search type is used
- v21.98: `apiConfig.js` loaded on the 12 pages that lacked it (the Search page had no backend URL and its dropdowns stayed empty); `localhost:3001` fallbacks removed from `services/api.js` and `test-query-intelligence.js`
- v21.97: header and footer load first, with retry, before the licence and login checks (no longer missing when those are slow); logo links to the site root
- v21.96: home page (`index.html`) is the start page and never redirects; shows Activate / Log In / open-app by state; user-facing summary replaces marketing text; login returns to the home page
- v21.93 – v21.95: tester login and every `/api/database/*` request require the machine's device licence to validate for customer `bonnie.troutman@gmail.com` (custmgr check, 5-minute cache, 1-hour grace for network failures only)
- v21.91 – v21.92: shared tester account; `/api/database/*` gated on a tester session; `tools/testdb.sh on|off|status` switches the remote DB settings in `.env-aips`

## v21.84 – v21.90
- v21.90: Manage menu item "Search Logs" renamed "View Logs"
- v21.89: admin-only **System Logs** tab on the logs page (`GET /api/system-logs`, `/api/system-logs/file`): read-only, tail of at most 8 MB, secrets redacted; session tokens no longer written to the server log; search-log rows rendered without `innerHTML`
- v21.88: backend and frontend listen on `127.0.0.1` only; `create-and-login-admin` refuses non-loopback requests
- v21.87: salted scrypt password hashing (`lib/auth/passwordHasher.mjs`); legacy SHA-256 hashes still verify and are upgraded at the next login
- v21.86: licence activation asks for the admin password; no built-in default admin account; an existing account must prove its password
- v21.85: removed the unauthenticated `debug-users` and `create-test-admin` endpoints and their User Management buttons
- v21.84: silent fallbacks replaced with hard errors: single-method search failures return HTTP 500 (`SearchOrchestrator.searchOne`); invalid `bearer-token-timeout` throws; `tier-access.json` load failure fails closed with a banner; missing parameter lists block the search; dotenv load failures are logged

## v21.77 – v21.83
- v21.83: `test-collections` uses collection settings with the benchmark overlay; context capped at 16384 in `searchSettings.mjs` and the recommender store (32768 is not used)
- v21.82: benchmark settings overlay applied in `collections-editor`
- v21.81: Collections page **Bulk Operations**: Process All, Benchmark All, Process AND Benchmark All (sequential)
- v21.80: benchmark records contextSize / topK / temperature / tokenLimit; those become the search defaults for the collection (recommender store schema v2, auto-migrated); legacy 8-char TestCode lookup removed (10-char codes are canonical); `db-query.mjs` deleted
- v21.79: `systemPromptName` returned by `/api/search`; `t1543311` / `t1553411` descriptions corrected; DB documented as optional
- v21.78: Benchmark section shows whether the collection has been benchmarked and hides Run Benchmark once it has; test plan T0–T18 complete
- v21.77: elapsed-time line on AI Document Chat, Hybrid, AI Direct and Smart Search results; `npm run lint` uses the security config; unused TTS tool removed

## v21.70 – v21.76
- v21.70: AI Search **Models** checkbox list; recommended models pre-checked and starred; checked models run one after another (never in parallel)
- v21.71 – v21.76: removed unconnected files, Fabric code and docs, legacy eslintrc and dead stylesheet links (GitHub zip 71 MB → ~29 MB)

## v21.60 – v21.69
- v21.69: Model(s) dropdown with a Recommended Model List (reverted)
- v21.65: remote DB optional (lazy pool; server starts without `DB_*`); search-logs DB export removed
- v21.64: remote MySQL DB used only by the test-harness pages; the recommender uses a machine-local store (`/Users/Shared/AIPrivateSearch/recommender/recommender-<PcCode>.json`)
- v21.62 – v21.63: cold-start fallback (machine-wide top models) and per-collection Benchmark with four generic prompts when a collection has none
- v21.60 – v21.61: model/PC-aware recommender (`GET /api/recommender/context`, `/api/recommender/models`) wired into AI Search
- v21.66 – v21.68: `test-nodocuments` parser and token-limit fixes; recommendation chip styling (chips later replaced)

## v21.44 – v21.59
- v21.59: per-run resource capture (resident memory, loaded context, model digest)
- v21.57 – v21.58: chunk-level hybrid retrieval, context-size formula, model-aware context clamp, stronger citation instruction; test harness uses saved collection settings
- v21.52 – v21.56: RAG scoring fixes (deterministic refusal guard, wider judge context, hardened score parser); display markup stripped from RAG prompts; hybrid keyword branch reads `embeddings.db` only
- v21.48 – v21.51: Hybrid Search became a RAG method; RAG prompt reworked; only the model's answer is scored; Fabric experiment removed
- v21.44 – v21.47: central error log with Test menu viewer; per-collection scoring footer on `test-collections`; Select All fixes on compare pages

## v21.43
- Full-prompt capture: the search record now stores what the model actually received, not just parameters. New DB columns on `searches` and `searches-testresults`:
  - `FullPrompt` — the exact assembled prompt sent to the model (AI Document Chat: domain context + instructions + injected document excerpts + question; direct/non-document path: the query)
  - `SystemPromptText` — the resolved system-prompt text (previously only the prompt name was stored)
  - `OriginalPrompt` — the user's query before query-intelligence improvement
  - `QueryWasImproved` — whether the intelligence layer rewrote the query
  - `DetectedQueryType` — fact / analysis / creative
- `AIDocumentChat` now returns its assembled `fullPrompt`; the search route surfaces `systemPromptText`, `originalQuery`, `wasImproved`, `detectedType`, and `fullPrompt`, and the client `exportToDatabase` maps them into the new columns
- Requires the accompanying DB migration (ALTER TABLE adding the 5 columns to both tables); see `docs/system-documentation/archive/aips-fullprompt-capture-migration.sql`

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

## v20.22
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
