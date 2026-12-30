# AIPrivateSearch v22 Regression Test Plan

**Version under test**: 22.54 or later · **Where**: the Mac mini (never the dev machine)
**Replaces**: `system-documentation/archive/aips-Test-plan-11-09.md` (v21.65–v21.78, all passed)

Tick each box and write the result on the `Result:` line. For a failure, record the page, the exact
message, and the matching lines from **View Logs → System Logs** (and the browser Console if relevant).

Accounts used: your own admin account, and the tester account `adm-prem-test@a.com`.

---

## A. Install and start

- [x] **A1 — Fresh install.** Install from the current DMG on a clean machine (or after Uninstall).
  - Pass: install completes; `/Users/Shared/AIPrivateSearch/sources/local-documents/` contains the six `Sample_*` folders (ten before v22.22) and no `test-collection`; `/Users/Shared/AIPrivateSearch/.env-aips` has no `API_KEY`, `NODE_ENV` or `EMAIL_*` lines.
  - Result: PASS. `.env-aips` is an empty file (no settings), as intended: it is optional and only the remote test DB reads it.
- [x] **A2 — Update keeps your data.** Add a collection of your own, then run Update.
  - Pass: the `Sample_*` folders are refreshed and your own collection and its documents are unchanged.
  - Result: PASS (v22.29 on the mini). Update to v22.29 kept the data.
- [x] **A3 — Start App.** Launch from the app icon three times (quit Chrome between launches).
  - Pass: the window never opens blank; it shows the home page with header and footer.
  - Result: PASS (v22.29 on the mini). Passed.
- [x] **A4 — Home page state.** Check the home page logged out, then logged in.
  - Pass: logged out shows "You are not logged in" and **Log In**; logged in shows "Logged in as …" with **Open AI Search**, **Exact Search**, **Collections** and the menu.
  - Result: PASS (v22.29 on the mini). Passed.

---

## B. Login and security

- [x] **B1 — Login/logout cycles.** Log in, log out, log in, log out (from User Management and from the user icon).
  - Pass: every step lands on a page with content; after login you return to the home page.
  - Result: PASS (v22.29 on the mini).
- [x] **B2 — Failed-login limit.** On a spare account, enter a wrong password 6 times.
  - Pass: the 6th attempt says "Too many failed logins for this account. Try again in N minute(s)." The correct password is also refused until the time passes.
  - Result: PASS (v22.29 on the mini).
- [x] **B3 — Admin-only areas.** Log in as a searcher (non-admin) account.
  - Pass: no **System Logs** tab on View Logs; saving a config file in Configurations is refused.
  - Result: PASS (v22.29 on the mini).
- [x] **B4 — Other origins refused.** On the mini in Terminal:
  `curl -s -X POST -H "Origin: https://example.com" http://localhost:56306/api/search -d '{}'`
  - Pass: `{"error":"Forbidden origin"}`.
  - Result: PASS (v22.29 on the mini).
- [x] **B5 — Not reachable from the network.** From another computer: `curl -m 5 http://<mini-ip>:56306/api/version` and `curl -m 5 http://<mini-ip>:56305/`.
  - Pass: both fail to connect.
  - Result: PASS (v22.29 on the mini).
  - [x] **B6 — Session survives a long run.** Start **Benchmark All Collections** and leave it running past one hour.
  - Pass: it finishes without "Authentication required" errors in its log.
  - Result: PASS (v22.20 and v22.22): Benchmark All ran 5h 54m and 2h 1m with no "Authentication required" errors.

---

## C. Tester account

- [x] **C1 — Tester login.** On a machine licensed to `bonnie.troutman@gmail.com`, log in as `adm-prem-test@a.com`.
  - Pass: the **Test** menu appears; the home page shows the tester note; admin and premium menus are present.
  - Result: PASS (mini).
- [x] **C2 — Results saved to the test database.** Run one test on the Test-n-Save page (test-nodocuments) and one on the Test Collections page. On Test-n-Save, **Test Results** lists the run as waiting, then running with the step and a seconds counter, then the result.
  - Pass: each shows `Saved to database (ID: n)`. The mini needs `.env-aips-db` in `/Users/Shared/AIPrivateSearch/` first (no `DB_*` lines in `.env-aips`).
  - Result: PASS (mini, v22.44): Test-n-Save (tester-only /api/tester-model) and Test Collections both saved to the database.
- [x] **C3 — Other accounts.** Log in as your own admin account.
  - Pass: no Test menu; opening `test-nodocuments.html` (or any other Test page) by its address shows "The Test pages are only available when logged in as the tester account." and returns to the home page, and no test can be run. (v22.36 and later; v22.35 let the test run and failed only at the save.)
  - Result: FAIL on v22.35; PASS on the mini after the v22.36/v22.37 fix.
- [x] **C4 — Settings file missing or incomplete.** On the tester machine: rename `/Users/Shared/AIPrivateSearch/.env-aips-db` to `.env-aips-db.off`, log in as the tester and run a test; then rename it back and run a test again (no restart).
  - Pass: with the file missing, clicking any **Test** menu item (Run, Analyze, Transfer or Error Log) shows "Database not configured: add the .env-aips-db file you were given …" at once and does not open the page; opening a Test page by its address shows the same message. After renaming the file back, the menu items open the pages and saving works without a restart. Logged in as another account, the Test menu is absent and nothing changes.
  - Result: PASS (mini).

- [x] **C5 — Transfer, then Result Analyst.** As the tester, on v22.48 or later. Test runs are saved to `searches`; the analysis pages (Result Analyst, Analyze Documents, Analyze No Documents, Compare) read only `searches-testresults`, so runs must be transferred before they can be analysed.
  **Before:** run `tools/sql` scripts 01–04 (rename, empty `searches`, keep only ND-001/D-001, give `searches-testresults` its own ids).
  **Use the category `C5-Test`**, not the default: a transfer REPLACES every `searches-testresults` row for its category and PcCode, so transferring under `D-001 Baseline-Small Models` would delete this Mac's renamed baseline rows.
  (1) **Run:** Test → Run → Documents (Test Collections). Set Test Category to `C5-Test`; run one test (for example M1) with two search models and score model `granite4.2:3b`. Each row gets a ✅ database badge.
  (2) **Transfer:** Test → Transfer → Transfer to Test Results; category `C5-Test` and this Mac's PcCode; press Transfer. The dialog says it moves 2 run(s) and deletes nothing (no `C5-Test` results yet); press OK.
  (3) **Check ids** (MySQL): `SELECT id, TestCategory, CreatedAt FROM \`searches-testresults\` WHERE TestCategory = 'C5-Test';` shows 2 rows whose ids continue after the highest existing id, not the `searches` ids (which started at 1).
  (4) **Analyse:** Test → Analyze → Result Analyst; check the two models, category `C5-Test` and the test from step 1; pick a chairman model (for example `gemma4:12b`); run it.
  (5) **Repeat the transfer:** run the same test once more under `C5-Test` and transfer again; the dialog now says it will DELETE 2 results and move 2.
  (6) **Clean up:** `DELETE FROM \`searches-testresults\` WHERE TestCategory = 'C5-Test';` and set Test Category back to `D-001 Baseline-Small Models`.
  - Pass: step 2 reports inserted 2 / removed 2; step 3 ids are new; the test appears in Result Analyst only after the transfer; two peer reviews appear, then the Chairman's Verdict (a failing model call shows "Failed: <reason>"); step 5 shows the replace warning with the right counts. Analyze No Documents has a **Test Category** filter. Result Analyst lists only document tests, so Test-n-Save runs never appear there.
  - Result: PASS (mini, v22.48).

---

## D. Search pages

- [x] **D1 — AI Search, several models.** Pick a benchmarked collection; the recommended models are starred and pre-checked. Search with two models checked, in Auto and in Advanced mode.
  - Pass: one section per model (the models in `models-list.json`: gemma4:12b, qwen3.5:4b, ministral-3:8b), the second waits for the first; context-fit note shown; each answer ends with an **Elapsed time** line; the performance table has one row per method and model, and its **Score** column shows "—" while Score answers is off. After choosing each collection, the Top K, Tokens, Context and Temperature lists stay filled (no "Search settings are not loaded" message). The User Prompts list offers the 3 generic prompts (GEN-Main topics, GEN-Key facts, GEN-Summary) for a collection with no prompts of its own.
  - Result: PASS (mini).
- [x] **D2 — Exact Search.** Line Search and Document Search on Sample_Law-Office for "power of attorney".
  - Pass: results with working document links (they open in a new tab). Result cards and the table show no percentage badge or score column (removed in v22.24).
  - Result: PASS (mini).
- [x] **D3 — No search without documents.** (v22.42) Log in as any account.
  - Pass: the main menu has no **Search** item; opening `search.html` by its address shows "not found"; AI Search and Exact Search need a collection; there is no Source Type list anywhere. In Terminal on the mini: `curl -s -X POST -H "Content-Type: application/json" http://localhost:56306/api/search -d '{"query":"x"}'` answers `Authentication required` (a request with a session but no collection is answered "A collection is required").
  - Result: PASS (mini, v22.42).
- [x] **D4 — Fewer results than the previous run** (touch-up T-02). On **Exact Search**, collection `Sample_Law-Office`, tick Line Search and Document Search. Search `power of attorney` and count the cards under each method against the **Results** column of the table. Without reloading, search a rarer term that returns fewer results (for example `Harper Baker`) and count again.
  - Pass: for each method the number of cards shown equals its **Results** number, and no card from the first search remains. (Expected to fail until T-02 is fixed. If it fails, write down the method and the two search terms. Optional: repeat on AI Search with Smart Search.)
  - Result: PASS (mini). T-02 did not reproduce on the Exact Search steps.
- [x] **D5 — Search failure is reported.** Quit Ollama, run an AI Search, then restart Ollama.
  - Pass: the result area shows "Search failed: …", not "No results found".
  - Result: PASS (mini). With Ollama quit, AI Search showed the search failure message; after restarting Ollama, searches worked again.
- [x] **D6 — Score answers.** (1) In Terminal on the mini, run the command below and save its output. (2) In AI Search choose collection `Sample_Law-Office`, mode **Advanced**, check only `gemma4:12b` and `qwen3.5:4b`, and check Hybrid Search and AI Document Chat (both together: this found the v22.43 embeddings bug; run it again on v22.43 or later). (3) Tick **Score answers** and pick `granite4.2:3b`. (4) Search `Who is the executor of John Smith's will?` and wait for both models. (5) Run the command again and compare.

  ```
  node /Users/Shared/AIPrivateSearch/repo/aiprivatesearch/tools/recommender-scores.mjs

  ```
  (v22.44 or later; on a Mac that is not updated yet, ask for the one-off script.)

  - Pass: each Hybrid Search and AI Document Chat answer ends with "Score: NN%" and the Performance Comparison **Score** column shows the same percentage;  in the command output `runs` for `Sample_Law-Office|gemma4:12b` and `Sample_Law-Office|qwen3.5:4b` each rise by 2 (one per scored method) and `ctx`, `topK`, `temp` and `tokens` are unchanged. With Score answers off, a further search changes nothing.
  - Result: PASS (mini, v22.44). gemma4:12b and qwen3.5:4b runs 7 -> 9 after one scored search with both methods; ministral-3:8b (not searched) stayed at 3; ctx 8192, topK 10, temp 0.1, tokens 1024 unchanged for all. All four answers scored 96% (found and fixed the v22.43 embeddings race on the way).

---

## E. Collections

- [x] **E1 — New collection.** Create a collection, upload a PDF and a Word file, run **Process Source Files**.
  - Pass: conversion, embedding and search settings complete; **View Manifest** shows the name, documents and `searchSettings`.
  - Result: PASS (mini, v22.48).
- [x] **E2 — Benchmark one collection.** In the editor, run **Run Benchmark**.
  - Pass: status changes to ✅ benchmarked and **Run Benchmark** stays visible (running it again works); AI Search then stars models for it. The log says it uses the 3 generic prompts.
  - Result: PASS (mini, v22.48).
- [x] **E3 — Bulk Process All Collections.** On the Collections page.
  - Pass: every `Sample_*` collection converts, embeds and gets search settings with no errors in the log.
  - Result: PASS (mini, v22.48).
- [x] **E4 — All document types.** Sample_DocType-Test was removed in v22.22; add a collection with one file of each supported type (see the Document Formats page).
  - Pass: every file converts and embeds; any failure names the file and the reason.
  - Result: PASS (mini, v22.48).
- [x] **E5 — Display checks.** Long collection names (e.g. `Sample_Family-Documents`) are not cut off in the Exact Search and AI Search dropdowns; parameter labels show; premium-only controls are hidden for a standard account.
  - Result: PASS (mini, v22.48).

---

## F. Logs and options

- [x] **F1 — View Logs.** Run one AI Search and one Exact Search, then open View Logs. Search Logs lists both (from v22.49 every AI Search and Exact Search method writes an entry, besides Benchmark and Test Collections runs), with the right search type, collection, model, result count and duration; the Search Type filter narrows the list. As an admin, System Logs lists the log files and the **Contains** filter works.
  - Result: PASS (mini, v22.49).
- [x] **F2 — Error Log.** As the tester account (the link is in Test → Diagnostics), the Error Log shows entries and Clear works.
  - Result: PASS (mini, v22.49).
- [x] **F3 — Activity logging.** On Options enable Activity Logging, log in, search on AI Search, then open Exact Search and search there, log out; then load the log and click Download.
  - Pass: `page_load`, `search_submitted` (Exact Search, or AI Search in Advanced mode; Auto mode logs `auto_search_submitted`), login and logout entries appear; the download saves `breadcrumbs.log`.
  - Result: PASS (mini, v22.49).
- [x] **F4 — PcCode tooltips** (touch-up T-01). Hover a PcCode on Analyze Tests or Compare.
  - Pass: hovering (or tabbing to) a PcCode shows a box with the user email, CPU, graphics, RAM and OS ("No PC details recorded" when the run stored none), also in the first table row and in the matrix header, and on Analyze Documents, Analyze No Documents and Compare. (Fixed in v22.50.)
  - Result: PASS (mini, v22.50).

---

## G. General

- [x] **G1 — No console errors** on the home page, AI Search, Collections and View Logs during the tests above.
  - Result: PASS (mini, v22.50).
- [x] **G2 — Header and footer** present on every page visited; the logo returns to the home page.
  - Result: PASS (mini, v22.50).
