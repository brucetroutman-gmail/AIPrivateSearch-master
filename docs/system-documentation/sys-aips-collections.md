# AIPrivateSearch Collections Guide

**Version**: 22.02

---

## What is a Collection?

A collection is a folder of documents that AIPrivateSearch can search. Each collection lives in:
```
/Users/Shared/AIPrivateSearch/sources/local-documents/[collection-name]/
```

Files in a collection folder:

| File | Purpose |
|------|---------|
| Your source files (`.pdf`, `.docx`, `.json`, ...) | Originals |
| `<name>.md` | Markdown converted from each non-Markdown source |
| `collection.json` | Manifest: documents, converted file names, and the saved `searchSettings` |
| `embeddings.db` | Chunk text and embeddings used by Smart Search, Hybrid Search and AI Document Chat |
| `index-cards.db` | Document index cards (see [Document Index Cards](#document-index-cards)) |

A collection needs a `collection.json` manifest. One without a manifest is reported as a legacy collection and must be deleted and recreated.

---

## Sample Collections

The repo ships `sources/local-documents/` with these samples, named `Sample_*`: `A-Poem`, `DocType-Test`, `Family-Documents`, `Federalist-Papers`, `Human-Resources`, `Law-Office`, `Medical-Practice`, `My-Emails`, `My-Literature`, `USA-History`, plus `test-collection`. Which ones exist on a given machine depends on the install.

---

## Creating a Collection

**Manage → Collections → Create New Collection.** The name may contain letters, numbers, hyphens and underscores only (no spaces). The server creates the folder and an empty manifest.

---

## Adding Documents

1. **Manage → Collections**, click **Edit** on the collection.
2. Click **Add Document** and choose one or more files (10 MB maximum per file).

The server checks content on conversion: JSON must parse, CSV/TSV must have the same column count on every row, and Markdown/text must not be empty. A bad file is reported with the reason and skipped.

### Supported formats
`.txt`, `.md`, `.pdf`, `.docx`, `.doc`, `.pptx`, `.ppt`, `.xlsx`, `.xls`, `.csv`, `.tsv`, `.rtf`, `.html`, `.htm`, `.odt`, `.ods`, `.odp`, `.epub`, `.key`, `.eml`, `.msg`, `.json`, `.yaml`, `.yml`, `.xml`, `.tex`, `.log`, `.sql`, `.css`, and source code (`.py`, `.js`, `.java`, `.cpp`, `.c`, `.h`). The list is in `lib/documents/documentProcessor.mjs`. Markdown is the native format.

---

## Process Source Files

The **Process Source Files** button on the collection editor does everything a collection needs for the AI methods. Select the documents (checkboxes), click the button and confirm.

| Step | What happens |
|------|--------------|
| 1. Convert | Each selected non-`.md` file is converted to Markdown and recorded in `collection.json`. `.md` files are skipped |
| 2. Embed | Existing embeddings for the collection are cleared, then each converted file is split into chunks (about 2000 characters, 150 overlap) and each chunk embedded using the `embed` model from `models-list.json`. Stored in `embeddings.db` |
| 3. Search settings | Derives `topK`, `temperature`, `contextSize` and `tokenLimit` from the chunk statistics and saves them in `collection.json` |

Step 2 rebuilds the whole collection's embeddings from the files selected in this run. Select every document you want searchable.

### Computed search settings (`lib/utils/searchSettings.mjs`)
| Setting | Rule |
|---------|------|
| `topK` | 5% of total chunks, rounded up to a multiple of 5, between 10 and 30 |
| `temperature` | 0.3 for long prose (average chunk over 1500 characters and more than 10 chunks per document), otherwise 0.1 |
| `tokenLimit` | 2048 for long prose, otherwise 1024 |
| `contextSize` | Estimated prompt (450 tokens of fixed text + topK × chunk tokens) + `tokenLimit`, rounded up to a power of two, **minimum 4096 and capped at 16384** |

Chunk tokens are estimated at 3 characters per token (4 for long prose) with a 10% size margin.

### Individual steps (hidden for the Standard tier)
A second row of buttons runs the steps separately: **Convert Source Files**, **Embed Converted Files**, **Remove Embeds**, **Test Search**, **View Embeds**. It is hidden for Standard-tier users (`.doc-index-edit-only` in `tier-access.json`). **View Manifest** and **Remove from Collection** are shown to everyone. **Remove Collection** is for administrators.

---

## Benchmark

The **Benchmark this collection** section of the editor measures how well each model answers questions about this collection, and stores the result locally so AI Search can recommend models. See `sys-aips-scoring.md` for how runs are scored and how recommendations are chosen.

### Status
The page asks the recommender for this collection (`GET /api/recommender/models?collection=...`).
- **✅ This collection has been benchmarked** appears when the recommender has collection-specific results, meaning at least one model has 2 or more scored runs on this collection and a context proven to fit (see `sys-aips-scoring.md`). The **Run Benchmark** button is then hidden.
- **⚠ Not yet benchmarked** appears otherwise (including after a single run), with **Run Benchmark** visible.

### Running it
1. Check the **search models** to include (all are checked by default), and choose a **score model**.
2. Click **Run Benchmark**.

For each prompt and each model, the page runs a scored search (`/api/search`, search type `auto`) and records the result.

| Item | Source |
|------|--------|
| Prompts | The collection's authored user prompts in `user-prompts.json` (`local_documents.<collection>`). If it has none, 4 generic prompts are used (the collection editor logs which) |
| Settings used | Benchmark-stored settings if present, else the collection's `searchSettings`, else defaults: context 4096, topK 10, tokens 2048, temperature 0.3 |
| Recorded locally | Weighted score, the model's resident memory and loaded context, and the settings used. Not the prompt, answer or chunks |
| Stored in | `/Users/Shared/AIPrivateSearch/recommender/recommender-<PcCode>.json`. Never the remote database |

### Settings precedence
When AI Search runs a collection, settings are resolved in this order:

1. Benchmark-stored settings for the collection (from the recommender store, when the collection has recommendations), then
2. the collection's `searchSettings` from **Process Source Files**, then
3. defaults (topK 10, temperature 0.3, context 4096, no token limit).

Values you pick in the page's Temperature / Context / Tokens / Top K lists override these for that search.

---

## Bulk Operations (Collections page)

Run across **all** collections, one collection at a time, with a log panel:

| Button | Action |
|--------|--------|
| **Process All Collections** | Convert, embed and compute search settings for every collection |
| **Benchmark All Collections** | Benchmark every collection using **all** search-category models in `models-list.json` and the first score-category model. Uses each collection's authored prompts, or the 4 generic prompts |
| **Process AND Benchmark All Collections** | For each collection: process, then benchmark it if processing succeeded |

Differences from the per-collection editor:
- Bulk process always processes every document in the collection's manifest; the editor processes the selected ones.
- Bulk benchmark uses all search models and the first score model; the editor lets you choose. Settings follow the same precedence (benchmark-stored, then `searchSettings`, then defaults).

---

## Document Index Cards

Index cards are AI-generated summaries per document (title, document type, summary, topics, keywords, entities, dates), stored in `index-cards.db` and searched by the Document Index method.

- The server can create, view, update and remove cards (`/api/multi-search/document-index-*`), using the first `document-index` category model in `models-list.json`.
- The current collection editor has **no button** that creates, opens or removes cards. The functions remain in `collections-editor.html` but are not wired to the page. The Exact Search and AI Search pages do not offer the Document Index method either (only `multi-mode-search.html` and the test pages reference it).

Treat Document Index Cards as available through the API and test pages only.

---

## Managing Collections

| Task | How |
|------|-----|
| See status per document | Collection editor table: **Source**, **Converted** (✓ link or ○), **Embedded** (✓ or ○) |
| Update after editing a document | Re-add the file, select it, run **Process Source Files** |
| Delete documents | Select them, **Remove from Collection** |
| Delete the collection | **Remove Collection** (admin only) |
| Clear embeddings only | **Remove Embeds** (not shown to Standard tier) |

---

## Best Practices

- Select all documents when you run **Process Source Files**, because it rebuilds the collection's embeddings.
- One topic per collection keeps results focused.
- Use descriptive file names; they appear in results and source links.
- Benchmark after processing so AI Search can recommend models and use measured settings.
- Add collection-specific prompts to `user-prompts.json` for a more useful benchmark.

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Smart/Hybrid Search or AI Document Chat returns nothing or a setup message | Run **Process Source Files** |
| A file is skipped with "Badly formed file" | Fix the file (valid JSON, consistent CSV columns) and add it again |
| "Collection has no manifest" | Delete and recreate the collection |
| No ★ models in AI Search | Run **Run Benchmark** for the collection |
| **Run Benchmark** button missing | The collection is already benchmarked |
| Collection not in the dropdown | Check the folder exists under `sources/local-documents/` |
| Collection name rejected | Use letters, numbers, hyphens, underscores only |
