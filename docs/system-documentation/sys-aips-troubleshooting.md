# AIPrivateSearch Troubleshooting Guide

**Version**: 22.58

---

## Where to look first

| What | Where |
|------|-------|
| Server and startup logs | **Manage → View Logs → System Logs** (admin only). Files are in `/Users/Shared/AIPrivateSearch/logs/`: `app-startup.log` / `startup.log` (installed launches), `server.log` (`start.sh`), `ollama.log`, `install.log` |
| Search log | **Manage → View Logs** (search log tab) |
| Central error log | **Test → Diagnostics → Error Log** (`logs/error-log.json`) |
| Browser console | DevTools → Console (Cmd+Option+J in Chrome) |

The System Logs tab lists `.log`, `.json` and `.txt` files, shows the tail of a file, and has a text filter. Session tokens, passwords and API keys are masked in the output.

---

## Startup Issues

### App won't start
| Symptom | Cause | Fix |
|---------|-------|-----|
| Configured port already in use (see `app.json`); server log shows `Port <n> is already in use` | Previous instance still running | Close all Terminal windows, restart app (the launchers also kill processes on both ports) |
| Folder locked error | VS Code or another app has the folder open | Close VS Code, restart app |
| `npm: command not found` | Node.js not installed | Run **aiprivatesearch.app** → **Install** |
| `ollama: command not found` (with `start.sh`) | Ollama not on `PATH` | Add `/Applications/Ollama.app/Contents/Resources` to `PATH` in `~/.zshrc` |
| Server exits at startup with `ports configuration not found or incomplete` or `bearer-token-timeout` errors | `/Users/Shared/AIPrivateSearch/config/app.json` missing or incomplete | Restore `app.json` (template: `client/c01_client-first-app/config/app.json`) and restart |
| Redirected to `config-error.html` ("Configuration Missing") | Browser could not load `./config/app.json` | Check the frontend server is running and `config/app.json` exists in the frontend directory |
| Backend starts but frontend 404 | Wrong working directory | Run `./start.sh` from the repo root |
| Server starts but logs `Remote database not configured` | `DB_*` settings absent | Normal. The database is optional (see Database Issues) |
| Searches and Benchmark runs fail with `Query analysis failed: the analysis model "<name>" is not installed` (HTTP 500) | The query classifier model named in the `analysis` entry of `models-list.json` is not installed on this machine (installs made before v22.11 may not have it) | Run `ollama pull <name>` (`granite4.2:3b` by default), or run Update from the app |
| `Query analysis failed: no analysis model is configured` | `models-list.json` has no entry with category `analysis` | Add `{ "category": "analysis", "modelName": "granite4.2:3b", "size": "2.2 GB" }` |
| `Query analysis parse failed: unrecognised query type …` | The classifier model answered outside the expected `fact` / `analysis` / `creative` format | Try again; if it repeats, choose another model for the `analysis` entry |

### Ollama not running
```bash
# Check if running
curl http://localhost:11434/api/tags

# Start manually
/Applications/Ollama.app/Contents/Resources/ollama serve

# Check available models
/Applications/Ollama.app/Contents/Resources/ollama list
```

---

## Login & Authentication

| Symptom | Cause | Fix |
|---------|-------|-----|
| Redirected to login on every page, or a page is blank / lists are empty | Session expired (lifetime is `bearer-token-timeout` seconds in `app.json`, shipped value 3600) or invalid | Log in again |
| `Session expired. Log in again.` in View Logs | Same | Log in again |
| Login succeeds but menu doesn't appear | `tierAccessManager` failed | Hard refresh (Cmd+Shift+R), check console for errors |
| Red banner at the top: "... Reload the page; if this continues, check config/tier-access.json." | `tier-access.json` failed to load from `/api/config/tier-access.json` | Reload. If it persists, check that `/Users/Shared/AIPrivateSearch/config/tier-access.json` exists and is valid JSON |
| "Authentication required" / "Invalid or expired session" API errors | `sessionId` missing from localStorage, or session expired | Clear localStorage, log in again |
| `Invalid credentials` | Wrong email or password, or the user is inactive | Check the account in User Management |
| Menu shows wrong items | Stale `tier-access.json` | Update the file in `/Users/Shared/AIPrivateSearch/config/`, restart, hard refresh |
| `Authentication required` (401) | Session expired or logged out | Log in again |
| `CSRF token missing` / `invalid` / `expired` (403) | Token missing, unknown or older than 1 hour (for example after a server restart) | Reload the page; the client retries once automatically. If it keeps failing, the page did not load `shared/utils/apiConfig.js` |
| `Forbidden origin` (403) | The page was opened from an origin other than `http://localhost` or `http://127.0.0.1` on the configured ports | Open the app at `http://localhost:56305` |
| `Too many failed logins for this account. Try again in N minute(s).` (429) | 5 failed logins for that email within 15 minutes | Wait the stated minutes, or restart the server (the count is in memory) |

### Tester account
| Symptom | Cause | Fix |
|---------|-------|-----|
| Login as `adm-prem-test@a.com` is refused with `The tester account cannot be used here: this machine is not licensed to the tester customer account (bonnie.troutman@gmail.com)` | The device licence on this machine does not validate for that customer | Activate the machine with the tester customer email. Other licence failures show the reason after the colon |
| Refusal text says `licence check could not run (...)` or `Validation failed...` | custmgr unreachable or licence client failed to start | Check the internet connection and retry. After a successful check, a network failure is excused for 1 hour |
| `The test database is only available when logged in as the tester account` (403) | Logged in as another user | Log in as `adm-prem-test@a.com` |
| `The test database is not available: <reason>` (403) | Tester licence check failed on a database request | Fix the licence as above |
| Test menu missing | Not logged in as the tester account | Log in as `adm-prem-test@a.com` (the account must first be created in User Management) |

Details: `docs/aips-tester-setup.md`.

### Clear session manually
Open browser DevTools → Application → Local Storage → delete `sessionId`, `userEmail`, `userUserRole`.

---

## Menu & Page Issues

| Symptom | Cause | Fix |
|---------|-------|-----|
| Menu items not showing after login | CSS show/hide not applied | Check console for `TIER CSS SHOW` logs, verify element counts > 0 |
| Header or footer missing | Shared fragment fetch failed right after startup. Fixed in v21.97: `common.js` now retries each fetch up to 5 times | Reload the page. If it persists, check the console for `Could not load ./shared/header.html` and that the frontend server is running |
| Menu shows on home page but not other pages | `header.html` not loading | Check network tab for failed `shared/header.html` fetch |
| Menu shows "Search / Multi" instead of "Exact Search / AI Search" | Old cached `index.html` | Hard refresh (Cmd+Shift+R) |
| Page cannot reach the backend (`Failed to fetch` on `/api/...`) | `window.API_BASE_URL` wrong, or backend not running | `shared/utils/apiConfig.js` must load first on the page and reads `./config/app.json`; check the console for `Set API_BASE_URL to:` |

---

## Search Issues

### No results returned

| Search Type | Likely Cause | Fix |
|-------------|-------------|-----|
| Line Search | No matching terms in documents | Try broader terms or wildcards (`term*`) |
| Document Search | Collection empty or no matches | Verify documents exist in collection |
| Smart Search | Collection not embedded | Collections editor → Process Source Files (or Embed Converted Files) |
| Hybrid Search | Collection not embedded | Collections editor → Process Source Files (or Embed Converted Files) |
| "requires embeddings to be created" for a collection that was processed | Before v22.43 an overlapping load could replace the collection's `embeddings.db` with an empty one | Update, then **View Embeds**: if it shows 0 chunks, run **Process Source Files** again. From v22.43 an unreadable database is reported as an error with the file name |
| AI Document Chat | Collection not embedded | Collections editor → Process Source Files (or Embed Converted Files) |

A search method that throws returns HTTP 500 with the error text (for example `smart-search failed: ...`) instead of an empty result. Check the message and the Error Log before assuming the collection is empty. A method that runs but finds nothing returns `No relevant documents found using the selected search method.`

### Search settings are not loaded
`ai-search.js` shows `Search settings are not loaded. Reload the page.` when the topK, temperature, context or token lists (`topk.json`, `temperature.json`, `context.json`, `tokens.json`) did not load into the dropdowns. Reload; if it persists, check those files in `/Users/Shared/AIPrivateSearch/config/`.

### Search returns wrong results
- **Line Search**: Check query uses AND logic: all terms must appear on the same line
- **Smart Search**: Re-embed collection if documents were recently updated
- **AI methods**: Try a different model or adjust temperature in Options
- **Settings changed unexpectedly**: Collection settings resolve as benchmark-stored values, then values computed by Process Source Files, then defaults. Re-running Benchmark or Process Source Files changes them.

### Search is very slow
- AI methods (Hybrid Search, AI Document Chat) can take many seconds; this is normal
- Large models are slower; try a smaller one
- The first query after startup is slower because the model loads into memory
- A large context size needs more RAM. `GET /api/recommender/context?model=<name>` advises a context from measured memory use; the computed context is capped at 16384

---

## Scoring Issues

| Symptom | Cause | Fix |
|---------|-------|-----|
| Scores not appearing | Score model not selected, or scoring failed (a scoring error is logged, and the search result is still returned) | Select a score model before searching; check the server log |
| Benchmark run shows `not scored: scorer reply is not valid JSON …` | The score model did not follow the JSON format (or ran out of tokens) | Try again; if it repeats, use another `score` model in `models-list.json` |
| `not scored: scoring prompt needs about N tokens, more than the largest scoring context` | The answer plus up to 12 source chunks is over 32768 tokens | Lower Tokens or Top K for the collection |
| Accuracy and Relevance score 1 on an answer under 15 words | ShortAnswerGuard: the short answer named no number, date or name from the sources | Intended behaviour (from v22.57 short answers that give such a detail keep the judge's score) |
| Accuracy and Relevance score 1 on an answer that says the information is unavailable | RefusalGuard: the answer claimed the data was missing but the sources contained the query terms | Review the sources and the answer; this is intended behaviour |
| Scoring takes very long | Large score model | Choose a smaller score model |
| Score model dropdown empty | Models not loaded | Check Ollama is running, check `models-list.json` has `score` entries, refresh |

---

## Collections Issues

| Symptom | Cause | Fix |
|---------|-------|-----|
| Collection not in dropdown | Folder doesn't exist | Create it on the Collections page, or create a folder in `/Users/Shared/AIPrivateSearch/sources/local-documents/` |
| Documents not appearing | Unsupported file format | See `document-formats.html` for supported formats |
| Index creation fails | AI model not available | Ensure Ollama is running |
| Embedding fails | Embedding model missing or `embeddings.db` problem | Check `ollama list` includes the `embed` model from `models-list.json` (`nomic-embed-text`), check the logs, try re-embedding |
| PDF upload fails | Password-protected PDF | Remove password protection before uploading |
| Search misses content | Embeddings outdated | Re-embed after document changes |
| Benchmark shows "Not yet benchmarked" | No benchmark data for this collection on this machine | Run Benchmark on the collection's editor page; data is stored in `/Users/Shared/AIPrivateSearch/recommender/` |

---

## Document Viewer Issues

| Symptom | Cause | Fix |
|---------|-------|-----|
| Document opens but no highlighting | Search term not passed | Use "View Document" link from results, not a direct URL |
| Viewer shows raw markdown | Browser rendering issue | Hard refresh |
| Wrong line highlighted | Line numbers shifted by edits | Re-index the document |

---

## Installed Mac Issues

| Symptom | Cause | Fix |
|---------|-------|-----|
| Changes not appearing after push | App not restarted or not updated | Restart via `aiprivatesearch.app` (Update). Whether Start App pulls from GitHub is done by the installer app and is unverified from this repo |
| Config changes not taking effect | The server reads `/Users/Shared/AIPrivateSearch/config/`, not the repo copy | Copy the changed file to the runtime config directory and restart |
| App running old version | Browser cache | Hard refresh (Cmd+Shift+R). The version is in the footer and `GET /api/version` |
| Cannot find server output | Launcher log location | System Logs: `app-startup.log` / `startup.log` |

---

## Database Issues

The remote MySQL database is optional and used only by the tester test pages. Normal use needs no database settings.

| Symptom | Cause | Fix |
|---------|-------|-----|
| `Database not configured` | One or more of `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` missing in `/Users/Shared/AIPrivateSearch/.env-aips` | Testers: put the `.env-aips-db` file you were given in `/Users/Shared/AIPrivateSearch/` (it needs all five `DB_*` lines); no restart. Others: nothing to fix |
| Test results not saving | Database off, wrong credentials, or MySQL unreachable | Verify `DB_HOST` / `DB_PORT` and the credentials in `.env-aips-db`; `DB_*` lines in `.env-aips` are ignored |
| Database call returns 403 | Not logged in as the tester account, or tester licence check failed | See Tester account above |
| Recommender or Benchmark data missing | These use the local store, never the remote DB | Check `/Users/Shared/AIPrivateSearch/recommender/recommender-<PcCode>.json` |

Delete or rename `.env-aips-db` to stop using the remote database on a machine.

---

## Browser Console Errors

### Useful debug logs to look for
```
🔐 TIER CSS SHOW: .menu-search → found 1 elements    ✅ good
🔐 TIER CSS SHOW: .menu-search → found 0 elements    ❌ element not in DOM
🔐 LICENSE CHECKER: Step 2d - Skipping enforcement   ℹ on index page, normal
🔓 MENU: Showing licensed content                    ✅ auth passed
```

### Common console errors
| Error | Meaning | Fix |
|-------|---------|-----|
| `Error loading shared components: Could not load ./shared/header.html` | Fragment fetch failed after 5 attempts | Reload; confirm the frontend server is running |
| `CRITICAL: Cannot load app.json configuration` | `apiConfig.js` could not read `./config/app.json` | Check the file and the frontend server |
| `Cannot read properties of null` | Element not found in DOM | Check HTML has expected element IDs |
| `401 Authentication required` | Session expired or logged out | Log in again |
| `403 CSRF token ...` / `403 Forbidden origin` | See Login | Reload; open the app at `http://localhost:56305` |
| `429 Too Many Requests` | Rate limit hit | Wait 60 seconds and retry |
| `429 Too many failed logins ...` | Login throttle | Wait the stated minutes or restart the server |

---

## Getting More Help

1. Check browser DevTools console for error messages
2. Open **View Logs → System Logs** (admin) and filter for the time of the problem
3. Check the Error Log page
4. Review `docs/system-documentation/` for relevant guides
5. Check `sys-aips-todo.md` for known issues and workarounds
