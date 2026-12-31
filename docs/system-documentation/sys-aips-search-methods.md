# AIPrivateSearch Search Methods Guide

**Version**: 22.60

---

## Overview

The server implements 5 search methods (`lib/search/`, run by `SearchOrchestrator`):

| Category | Methods | Where offered in the UI |
|----------|---------|-------------------------|
| Exact (no AI model) | Line Search, Document Search | **Exact Search**: both |
| AI | Smart Search, Hybrid Search, AI Document Chat | **AI Search** (all three). The **Search** page offers Line, Document, Smart, Hybrid, AI Document Chat one at a time |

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

---

## Page behaviour

| Page | Modes | Query intelligence |
|------|-------|--------------------|
| AI Search | **Auto** (default) and **Advanced** | Auto: yes, via `POST /api/search/analyze-query`. Advanced: no, the selected methods run through `/api/multi-search/*` as typed |
| Search | One search type at a time. No Auto/Advanced toggle (v21.99) | The server applies it (see below) |
| Exact Search | Line and Document Search | No |

### Auto mode (AI Search)
1. A local model (the first `analysis` entry in `models-list.json`, `granite4.2:3b` by default; there is no built-in default) classifies the query as `fact`, `analysis` or `creative` and rates its quality. If there is no `analysis` entry, the model is not installed, or its answer is not in the expected format, analysis fails and the search shows an error instead of continuing.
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
AI Search scores Hybrid Search and AI Document Chat answers when **Score answers** is on (see `sys-aips-scoring.md`).

The collection Benchmark and the test pages call `POST /api/search`; Test-n-Save and Result Analyst call the tester-only `POST /api/tester-model` (a plain model answer, no documents). The route applies the Query Intelligence layer to every request unless the body has `useIntelligence: false`, and no page in the client sets that. For these callers the query may be improved. A supplied `searchType` is respected (`auto` or missing means "choose"), and Temperature, Top K, Context and System prompt are filled only when not supplied. If the layer fails, the request fails with an error; it does not continue with defaults.

### Several models at once (AI Search)
Checked models run **one after another**, never in parallel, so two large models are not resident at the same time. Methods selected in Advanced mode run together for one model. Each model gets its own result section.

### Elapsed time
Results of the AI-backed methods (AI Document Chat, Hybrid Search, Smart Search) show `⏱ Elapsed time: N.Ns` under the results. The value is the browser-measured time for that call.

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

---

## AI Methods

All AI methods call Ollama on `localhost:11434`. Context size is clamped to the model's native maximum.

### 3. Smart Search

Semantic similarity over embedded chunks.

- The query is embedded and compared by cosine similarity with every chunk of the collection (chunks and vectors are in the collection's `embeddings.db`, an SQLite file read with sql.js).
- Returns the top chunks (5 from the AI Search page), each with a short "why it matched" line, an excerpt and a document link (no match percentage is shown).
- No generated answer.

**Requires:** the collection processed (**Process Source Files**). Otherwise it returns a setup message. **Speed:** medium.

### 4. Hybrid Search (RAG)

Retrieves chunks two ways, merges them, and has the model write an answer.

1. Keyword score: TF-IDF over the collection's embedded chunks, plus +0.5 for an exact phrase match and +0.2 per query word present. Normalised to 0-1.
2. Semantic score: cosine similarity over all chunks (0-1).
3. Combined score = 0.3 × keyword + 0.7 × semantic. Chunks are merged by file and chunk index and re-ranked.
4. The top `topK` reranked chunks go into a prompt, and the selected model writes an answer that cites source numbers. For a collection-wide question (see below), the `topK` chunks are picked coverage-first: each document's best chunk before any document's second chunk.
5. Source links are appended to the answer. The saved result includes the chunks and the full prompt.

If no model is passed (API use), it returns ranked excerpts instead of an answer (the keyword and semantic scores are used only to rank them and are not shown).

**Requires:** processed collection and a model. **Speed:** slow (retrieval + generation). **Scored on:** the model's answer only, not the appended source links.

### 5. AI Document Chat (RAG)

Answers the question from the most relevant chunks.

1. The query type (fact, analysis, creative, general), detected by a separate TF-IDF and keyword classifier (`queryTypeDetector.mjs`), adjusts topK, temperature, context and token limit.
2. All chunks are ranked by similarity; those with similarity below 0.1 are dropped.
3. A keyword filter puts chunks containing query keywords first. In a multi-document collection the keywords are expanded with frequent terms from the top document (pseudo-relevance feedback), and each document with no keyword match still contributes its best chunk, after the matches. In a single-document collection only chunks within 20% of the top similarity are kept.
4. Diversity: at most 3 chunks per document for fact and general queries; no per-document cap for analysis and creative queries.
5. The limit is `topK`. For queries such as "list", "find", "which", "all", it is raised to what fits in the context. For a collection-wide question the chunks are picked coverage-first, as in Hybrid Search.
6. The chunks go into a prompt, and the model writes an answer citing source numbers. Source links are appended, and a note is added when more matching chunks existed than were sent.

**Requires:** processed collection and a model. **Speed:** slowest. **Scored on:** the model's answer only.

### Collection-wide questions (Hybrid Search and AI Document Chat)

`lib/search/collectionScope.mjs` detects them with phrase patterns, not the query-type classifier: "this/the/these collection" or "documents", "across", "most common", "types/kinds of", "overview", "summary/summarize", "main topics". For these, chunks are picked coverage-first (above), and past `topK` to one chunk per document. The context is raised to 12288 or 16384 if those chunks need it (never lowered); if 16384 is still too small, as many documents as fit are sent. The budget assumes 3.3 characters per token, 400 tokens of instructions and the answer's token limit.

When the question also asks about the documents themselves (types, kinds, a list, a number, "how many" or "which" followed by documents, files, records or forms), the prompt also lists the collection's document titles from `collection.json`, labelled "titles only, contents not shown", and the answer instructions say to count, list or name documents from the titles and to use the excerpts only for what a document says. Up to 100 titles are listed; a larger collection gets only a count per file type, without that instruction.

---

## Performance Comparison

| Method | Speed | Setup | Uses AI model | Result |
|--------|-------|-------|---------------|--------|
| Line Search | Very fast | None | No | Matching lines |
| Document Search | Fast | None | No | Ranked documents |
| Smart Search | Medium | Process | Embedding model only | Similar chunks |
| Hybrid Search | Slow | Process | Yes | Generated answer + sources |
| AI Document Chat | Slowest | Process | Yes | Generated answer + sources |

## Collection Setup Requirements

| Method | Needs Process Source Files (embeddings) |
|--------|----------------------------------------|
| Line Search | No |
| Document Search | No |
| Smart Search | Yes |
| Hybrid Search | Yes |
| AI Document Chat | Yes |

Line Search and Document Search read the converted `.md` (and `.json`) files, so the files must be converted. **Process Source Files** does conversion, embedding and search settings in one step (see `sys-aips-collections.md`).
