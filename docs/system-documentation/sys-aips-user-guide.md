# AIPrivateSearch User Guide

**Version**: 22.30 | For end users of the AIPrivateSearch platform

---

## Getting Started

### Open the app
- Run **aiprivatesearch.app** and choose **Install** (first time) or **Update**, then **Start App**.
- Open `http://localhost:<frontend-port>` in your browser. The port is `ports.frontend` in `app.json` (56305 in the shipped config).
- The app only accepts connections from the computer it runs on. You cannot open it from another machine.

### First-time activation
1. On the **home page**, click **Activate (60-day free trial)**.
2. Enter your licence email and choose an **admin password** (8 or more characters).
3. After activation you are logged in as the administrator for this computer. There is no default account.

### Log in
- If you are not logged in, the home page shows **Log In**. Enter your email and password. After login you return to the home page, or to the page you were trying to open.
- If the home page says the server is not responding, start the app with **Start App** and reload.

### Home page
The home page is the start page. It shows the current state:

| State | What you see |
|-------|--------------|
| Computer not activated | **Activate** |
| Activated, not logged in | **Log In** |
| Logged in | Who you are logged in as, plus **Open AI Search**, **Exact Search** and **Collections** |

---

## Menu

| Menu item | Purpose |
|-----------|---------|
| **Search** | Classic search page: one search type at a time, optional scoring |
| **Exact Search** | Non-AI methods: Line Search, Document Search |
| **AI Search** | AI methods with Auto and Advanced modes; several models at once |
| **Test** | Testers only (see [Tester accounts](#tester-accounts)) |
| **Manage** | Collections, Models, Configurations, TestCode Checker, View Logs, User Management |
| **Guides** | Help pages |
| **Options** | Dark mode and optional activity logging |

What you see in **Manage** depends on your tier and role:

| Item | Who sees it |
|------|-------------|
| Collections, View Logs | Everyone |
| Models, Configurations | Premium tier and above |
| TestCode Checker | Professional tier |
| User Management | Administrators |

---

## Exact Search

Best for finding specific text, phrases, names or dates.

1. Open **Exact Search**.
2. Select a **Collection**.
3. Check one or both methods (Line Search, Document Search).
4. Enter your **query** and click **Search Selected Methods**.

**Line Search**
- Finds matching lines, with line numbers and document links.
- Words you type must all appear on the line, and Boolean `AND`, `OR` and `NOT` are supported. Matching is by substring (wildcards are always on): `invest` matches invest, investing, investment.
- Shows up to 50 results.

**Document Search**
- Ranks whole documents by relevance and shows excerpts.
- Best for finding which documents cover a subject.

Neither method uses an AI model, so they work on any collection once it has been processed.

---

## AI Search

Best for questions that need understanding or an answer written from your documents.

### Choose models
- The **Models** list has one checkbox per installed search model.
- Models marked with a star (for example `★ 97`) are the ones the app recommends for the selected collection, based on benchmark scores measured on this computer. Recommended models are checked for you.
- If the collection has no benchmark data yet, the note says the stars are "top models across all collections". With no data at all, no stars are shown and your last choice (or the first model) is checked.
- Check or uncheck any model. **Use recommended** restores the recommended selection.
- If you check several models, they run **one after another**, not at the same time, and each model gets its own result section.

### Context note
Premium users see Temperature, Context, Tokens and Top K lists. Under **Context** the app shows:
- **✓** the context fits this computer's memory for that model (it has been seen to work), or
- **⚠** the context is larger than this computer has been seen to handle for that model, and it will be reduced. The note suggests a lower value.

### Auto mode (default)
1. Open **AI Search**, leave **🤖 Auto** selected.
2. Select a **Collection** and one or more **Models**.
3. Enter your **query** and click **Search**.

The app classifies the query as a fact, an analysis or a creative request. It improves vague queries and shows you the improved version. It then runs **Hybrid Search** (facts) or **AI Document Chat** (analysis and creative). A **🧠 Smart Search Details** panel shows what it chose.

### Advanced mode
1. Select **⚙️ Advanced**.
2. Choose a collection, models, and one or more methods (Smart Search, Hybrid Search, AI Direct, AI Document Chat).
3. Click **Search Selected Methods**.

Your method choice is used as given.

### Reading AI results
- A line under each AI result shows the **elapsed time** (for example `⏱ Elapsed time: 12.3s`).
- A **Performance Comparison** table lists method, result count and time.
- If a method fails, the result area shows an error message. It does not say "no results" for a failure.

### The methods

**Smart Search** — finds text with similar meaning, even with different wording. Needs the collection to be processed.

**Hybrid Search** — combines keyword matching and meaning-based matching, ranks the best passages, and has the model write an answer from them. Needs a processed collection and a model.

**AI Direct** — asks the model, document by document, whether the start of each document (first 800 characters) contains your topic. It does not read whole documents or answer from the collection as a whole.

**AI Document Chat** — finds the most relevant passages and has the model write an answer from them, with source links.

---

## Search (classic page)

The **Search** page runs one search at a time. It no longer has an Auto/Advanced toggle (v21.99); the controls are always shown. If the Temperature, Context, Tokens or Top K lists do not load, the page shows "Search settings are not loaded. Reload the page." and does not search.

1. Choose a **Source Type**: Local Model Only, Local Documents Only, or Local Model and Documents.
2. For documents, choose a **Collection** and a **Search Type**.
3. Choose a **Search Model**, and enter your prompt (or pick a saved **User Prompt**).
4. Optionally check **Generate scores** and pick a **Score Model**.
5. Click **Submit**.

Premium users can also set Temperature, Context, Tokens and Top K, and show the source chunks.

---

## Scoring

Scoring asks a second model to rate an answer. It is on the **Search** page (check **Generate scores**), and is used automatically by the collection **Benchmark**. On the AI Search page, check **Score answers** and pick a score model to score Hybrid Search and AI Document Chat answers. Search results no longer show per-result match or relevance percentages; the only scores shown come from the scoring process. The Performance Comparison table's **Score** column shows each answer's score (— when not scored). Each score is added to that collection's model ranking, so everyday use improves the stars. It needs one collection selected and adds time per answer.

| Criterion | Weight | What it measures |
|-----------|--------|-----------------|
| Accuracy | 4 | Does the answer match the facts (and the source passages) |
| Relevance | 3 | Does it answer the question |
| Organization | 1 | Clarity and structure |

Each criterion is rated 1 to 3. The percentage is `(accuracy×4 + relevance×3 + organization×1) / 24 × 100`, so the lowest possible score is 33% and the highest is 100%. See `sys-aips-scoring.md` for details.

---

## Reading results

- **Excerpt**: matching text, with your search terms highlighted.
- **Document link / View Document**: opens the document with your terms highlighted.
- **Line number**: Line Search results link to the matching line.
- By default the first 5 results are shown. Click **Show all X results** to expand.

---

## Collections

A collection is a folder of your documents. Go to **Manage → Collections**.

1. Enter a name (letters, numbers, hyphens, underscores) and click **Create Collection**.
2. Click **Edit** on a collection, then **Add Document**.
3. Select the files and click **Process Source Files**. This converts them to Markdown, builds the search index (embeddings), and works out suggested search settings.
4. The **Benchmark** section (below the document list) shows **✅ benchmarked** or **⚠ not yet benchmarked**. Click **Run Benchmark** to build model recommendations for this collection. It runs several models and can take a few minutes.

On the **Collections** page, **Bulk Operations** run across every collection, one at a time: **Process All Collections**, **Benchmark All Collections**, and **Process AND Benchmark All Collections**.

Many file types are supported (for example `.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`). See **Guides → Supported File Formats**. Details are in `sys-aips-collections.md`.

---

## View Logs

**Manage → View Logs** has two tabs:
- **Search Logs**: searches run from the Search page, filterable by date and search type.
- **System Logs**: administrators only. A read-only view of the server, installer and other log files. Passwords and session tokens are hidden.

---

## Options

- **Enable Dark Mode**.
- **Enable Activity Logging**: when on, page navigation, searches, errors and login events are recorded to help the support team.

---

## Tester accounts

The shared tester login is `adm-prem-test@a.com`. It only works on a machine licensed to the tester customer account. It shows the **Test** menu and saves test results to the remote test database. Everyone else does not see the Test menu. Setup steps are in `docs/aips-tester-setup.md`.

---

## Tips

- Start with **Exact Search** for known words, and use **AI Search** for questions.
- **Line Search** is the fastest method.
- AI methods take longer with bigger models. Several models run one after another, so the total time adds up.
- Run **Benchmark** on a collection so AI Search can recommend models for it.
- Process a collection again after you change its documents.

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Home page says the server is not responding | Start the app with **Start App** and reload |
| No results from Smart Search or Hybrid Search | Process the collection (**Process Source Files**) |
| AI methods show an error right after a search | Read the message. Common causes: the model is not installed, Ollama is not running, the collection is not processed. Auto mode and every search also need the analysis model (`granite4.2:3b`, the `analysis` entry in `models-list.json`) |
| No stars in the Models list | The collection has not been benchmarked yet |
| ⚠ context note | Lower **Context** to the suggested value |
| Scores not appearing | On the Search page, check **Generate scores** and pick a score model |
| Cannot log in as the tester account | The computer is not licensed to the tester customer account |
| Document viewer not highlighting | Try a simpler search term |
