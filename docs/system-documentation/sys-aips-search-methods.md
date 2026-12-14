# AIPrivateSearch Search Methods Guide

**Version**: 22.02

---

## Overview

The server implements 7 search methods (`lib/search/`, run by `SearchOrchestrator`):

| Category | Methods | Where offered in the UI |
|----------|---------|-------------------------|
| Exact (no AI model) | Line Search, Document Search, Document Index | **Exact Search**: Line Search and Document Search. Document Index has no page in the current menu (see below) |
| AI | Smart Search, Hybrid Search, AI Direct, AI Document Chat | **AI Search** (all four). The **Search** page offers Line, Document, Smart, Hybrid, AI Direct, AI Document Chat one at a time |

Two of the AI methods generate an answer from retrieved text (RAG): **Hybrid Search** and **AI Document Chat**. Smart Search returns ranked passages with no generated answer.

---

## Quick Selection Guide

| Your goal | Best method |
|-----------|-------------|
| Find a specific phrase or name | Line Search |
| Find which documents cover a topic | Document Search |
| Find conceptually related passages | Smart Search |
| Fact question answered from your documents | Hybrid Search |
| Analysis, comparison or summary from your documents | AI Document Chat |
| Check which documents mention a topic, using the model | AI Direct |
| Ask the model without documents | Search page, source type **Local Model Only** |

---

## Page behaviour

| Page | Modes | Query intelligence |
|------|-------|--------------------|
| AI Search | **Auto** (default) and **Advanced** | Auto: yes, via `POST /api/search/analyze-query`. Advanced: no, the selected methods run through `/api/multi-search/*` as typed |
| Search | One search type at a time. No Auto/Advanced toggle (v21.99) | The server applies it (see below) |
| Exact Search | Line and Document Search | No |

### Auto mode (AI Search)
1. A local model (`gemma2:2b`, fixed in `QueryAnalyzer`) classifies the query as `fact`, `analysis` or `creative` and rates its quality. If that model is not installed, analysis fails and the search shows an error instead of continuing.
2. A vague query may be improved. The improved text is shown in **🧠 Smart Search Details**.
3. The method is chosen from the type:

   | Detected type | Selected method |
   |---------------|-----------------|
   | fact | Hybrid Search |
   | analysis | AI Document Chat |
   | creative | AI Document Chat |
   | unknown | Hybrid Search |

4. Only that method runs, once per checked model. Your Collection, Temperature, Context, Tokens and Top K selections are used.

`selectSearchMethod()` never returns a non-AI method, so Auto never falls back to Line Search.

### Query intelligence on `POST /api/search`
The Search page, the collection Benchmark and the test pages all call `POST /api/search`. The route applies the Query Intelligence layer to every request unless the body has `useIntelligence: false`, and no page in the client sets that. For these callers the query may be improved. A supplied `searchType` is respected (`auto` or missing means "choose"), and Temperature, Top K, Context and System prompt are filled only when not supplied. If the layer fails, the request fails with an error; it does not continue with defaults.

### Several models at once (AI Search)
Checked models run **one after another**, never in parallel, so two large models are not resident at the same time. Methods selected in Advanced mode run together for one model. Each model gets its own result section.

### Elapsed time
Results of the AI-backed methods (AI Document Chat, Hybrid Search, AI Direct, Smart Search) show `⏱ Elapsed time: N.Ns` under the results. The value is the browser-measured time for that call.

### Errors
A single method that fails returns an error (HTTP 500, `{ error }`), and the page shows `Search failed: <message>`. It is no longer reported as "No results". When several methods run in one `/api/multi-search/multi-method` call, a failing method is returned as `{ error, results: [] }` while the others still return.

---

## Exact Methods

### 1. Line Search

Scans the collection's `.md` and `.json` files line by line.

- Terms are matched by substring; wildcards are always on (`invest` matches investing, investment).
- Multiple terms are ANDed; Boolean `AND`, `OR`, `NOT` are recognised.
- Adjacent matches within 4 lines are merged into one result.
- Scored by whole word vs substring, term coverage, line density and position in the file.
- Default maximum 50 results.

**Best for:** phrases, names, dates, codes, IDs. **Returns:** matching lines with line numbers, document links and highlighted terms. **Speed:** very fast (file reads only). **Setup:** none beyond converted files.

### 2. Document Search

Ranks whole documents with a Lunr full-text index (title field boosted) plus substring matching for wildcard terms.

**Best for:** finding which documents cover a topic. **Returns:** ranked documents with excerpts. **Speed:** fast. **Setup:** none beyond converted files.

### 3. Document Index (index cards)

Searches AI-generated index cards stored in the collection's `index-cards.db`. A SQL query matches the query terms against title, keywords, topics, entities, summary and content, with weights (title 3, keywords/key phrases/topics 2, summary 1, content 0.5).

**Requires:** index cards, created by the server with the `document-index` model from `models-list.json`.

**Availability:** the current collection editor and the Exact Search and AI Search pages have no control for creating or searching index cards. The method is reachable through the API (`/api/multi-search/document-index*`), `multi-mode-search.html` (not in the menu) and the test pages. Treat it as not user-facing in v22.00.

---

## AI Methods

All AI methods call Ollama on `localhost:11434`. Context size is clamped to the model's native maximum.

### 4. Smart Search

Semantic similarity over embedded chunks.

- The query is embedded and compared by cosine similarity with every chunk of the collection (chunks and vectors are in the collection's `embeddings.db`, an SQLite file read with sql.js).
- Returns the top chunks (5 from the AI Search page), each with a match percentage, a short excerpt and a document link.
- No generated answer.

**Requires:** the collection processed (**Process Source Files**). Otherwise it returns a setup message. **Speed:** medium.

### 5. Hybrid Search (RAG)

Retrieves chunks two ways, merges them, and has the model write an answer.

1. Keyword score: TF-IDF over the collection's embedded chunks, plus +0.5 for an exact phrase match and +0.2 per query word present. Normalised to 0-1.
2. Semantic score: cosine similarity over all chunks (0-1).
3. Combined score = 0.3 × keyword + 0.7 × semantic. Chunks are merged by file and chunk index and re-ranked.
4. The top `topK` reranked chunks go into a prompt, and the selected model writes an answer that cites source numbers.
5. Source links are appended to the answer. The saved result includes the chunks and the full prompt.

If no model is passed (API use), it returns ranked excerpts with a score breakdown instead of an answer.

**Requires:** processed collection and a model. **Speed:** slow (retrieval + generation). **Scored on:** the model's answer only, not the appended source links.

### 6. AI Direct

Asks the model, for each document in the collection, whether that document is about the query.

- Reads every `.md` and `.json` file in the collection (or all collections if none is chosen), and sends the **first 800 characters** of each with the prompt "Does this text contain information about <query>?".
- A document counts as a match when any query word literally appears in its text. If it matches but the model's reply contains "no" or is very short, the reply is replaced with "This document contains: <words>".
- Matches are listed first, then non-matches marked `(No Match)`. A failed call for one document is shown as `(Error)` for that document.
- Runs the per-document calls in parallel.

It does not use embeddings, and it does not read past the first 800 characters. This is a document-by-document check, not an answer to the question.

On the Search page with source type **Local Model Only** (no collection), the query goes straight to the model and the model's answer is returned.

**Requires:** a model. **Speed:** slow for large collections (one model call per document).

### 7. AI Document Chat (RAG)

Answers the question from the most relevant chunks.

1. The query type (fact, analysis, creative, general), detected by a separate TF-IDF and keyword classifier (`queryTypeDetector.mjs`), adjusts topK, temperature, context and token limit.
2. All chunks are ranked by similarity; those with similarity below 0.1 are dropped.
3. A keyword filter keeps chunks containing query keywords. In a multi-document collection the keywords are expanded with frequent terms from the top document (pseudo-relevance feedback). In a single-document collection only chunks within 20% of the top similarity are kept.
4. Diversity: at most 3 chunks per document for fact and general queries; no per-document cap for analysis and creative queries.
5. The limit is `topK`. For queries such as "list", "find", "which", "all", it is raised to what fits in the context.
6. The chunks go into a prompt, and the model writes an answer citing source numbers. Source links are appended, and a note is added when more matching chunks existed than were sent.

**Requires:** processed collection and a model. **Speed:** slowest. **Scored on:** the model's answer only.

---

## Performance Comparison

| Method | Speed | Setup | Uses AI model | Result |
|--------|-------|-------|---------------|--------|
| Line Search | Very fast | None | No | Matching lines |
| Document Search | Fast | None | No | Ranked documents |
| Document Index | Very fast | Index cards | No | Index cards |
| Smart Search | Medium | Process | Embedding model only | Similar chunks |
| Hybrid Search | Slow | Process | Yes | Generated answer + sources |
| AI Direct | Slow | None | Yes | Per-document yes/no style replies |
| AI Document Chat | Slowest | Process | Yes | Generated answer + sources |

## Collection Setup Requirements

| Method | Needs Process Source Files (embeddings) | Needs index cards |
|--------|----------------------------------------|-------------------|
| Line Search | No | No |
| Document Search | No | No |
| Document Index | No | Yes |
| Smart Search | Yes | No |
| Hybrid Search | Yes | No |
| AI Direct | No | No |
| AI Document Chat | Yes | No |

Line Search, Document Search and AI Direct read the converted `.md` (and `.json`) files, so the files must be converted. **Process Source Files** does conversion, embedding and search settings in one step (see `sys-aips-collections.md`).
