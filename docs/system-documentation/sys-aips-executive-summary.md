# AIPrivateSearch Executive Summary

**Version**: 22.01 | **License**: CC BY-NC-ND | **Website**: AIPrivateSearch

---

## What It Is

AIPrivateSearch is a local-first AI document search platform. It enables professionals and individuals to search, analyze, and interact with their private documents using AI models that run entirely on their own machine — no document data leaves the device.

---

## The Problem It Solves

Most AI search tools send your documents to cloud servers for processing. For medical practices, law firms, and anyone handling sensitive information, this is unacceptable. AIPrivateSearch solves this by running all AI processing locally via Ollama, giving users the power of AI search with complete data privacy.

---

## Key Capabilities

**7 Search Methods**
- Exact methods: Line Search, Document Search, Document Index Cards
- AI methods: Smart Search, Hybrid Search, AI Direct, AI Document Chat
- Focused pages: Exact Search (non-AI methods) and AI Search (AI methods, with a Models checkbox list; recommended models are pre-checked and starred, and checked models run one after another)
- Query Intelligence: AI Search can analyze a query, improve vague ones, and pick the search method and parameters

**AI Scoring**
- Automated response quality evaluation on a 1-3 scale
- Weighted scoring: Accuracy (3x), Relevance (2x), Organization (1x)
- Uses a second local AI model — no external scoring service

**Document Collections**
- Organize documents into named collections
- Support for markdown, text, PDF (extracted in pure JavaScript, no system binary), and other formats
- Vector embeddings for semantic search, stored locally in a per-collection SQLite file
- Hybrid Search combines semantic and keyword retrieval at chunk level
- Per-collection Benchmark records the best context size, topK, temperature and token limit, which become that collection's search defaults
- Bulk Operations: Process All, Benchmark All, or both, run one after another

**Model Flexibility**
- Works with any Ollama model
- Choose different models for search vs scoring
- A model- and computer-aware recommender suggests models from local benchmark history

**Licensing and Access**
- Device licence activation, which asks for the admin password
- No built-in default admin account; passwords are stored with salted scrypt hashing
- Backend and frontend listen on `127.0.0.1` only
- Admin-only System Logs tab (read-only, secrets redacted)

**Multi-Application Suite**
- `aiprivatesearch` — main search app
- `aiprivatesearchcustmgr` — customer and license management
- `aiprivatesearchweb` — marketing website and installer (`aiprivatesearch.app`)

---

## Target Markets

| Market | Use Case |
|--------|----------|
| Medical practices | Patient records, clinical notes, HIPAA-compliant search |
| Law firms | Case files, contracts, legal research |
| Professional services | Policies, procedures, client documents |
| Family / personal | Personal records, financial documents, family history |
| Research | Academic papers, reference materials |

---

## Subscription Tiers

| Tier | Price | Computers | Key Features |
|------|-------|-----------|-------------|
| Standard | $49/yr | 1 | Search, scoring, collections |
| Premium | $199/yr | 5 | + Model management, config editing, doc index editing |
| Professional | $2,999 one-time | Unlimited | Full access, all features |

---

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Vanilla JS, HTML, CSS (no framework) |
| Backend | Node.js 22+ / Express (ES modules) |
| AI Models | Ollama (local) |
| Vector Search | SQLite (`embeddings.db` per collection) |
| Database | MySQL — optional; used only by the test-harness pages (Test menu) and available only to the tester account |
| Platform | macOS (tested on macOS 12+) |

---

## Competitive Advantages

- **Privacy-first**: All processing on-device, zero cloud dependency for core features
- **No per-query cost**: Local models mean no API fees
- **7 search methods**: Exact and AI methods in one platform
- **Model agnostic**: Use any Ollama-compatible model
- **Open scoring**: Transparent weighted scoring methodology
- **CC BY-NC-ND license**: Source available, non-commercial use protected

---

## Current Status (v22.00)

✅ All 7 search methods implemented
✅ Scoring system with weighted percentage output
✅ Document collections with processing, embedding and per-collection benchmark
✅ Model/PC-aware recommender
✅ Role-based access control (tier + role), session authentication
✅ Hardened local install: loopback-only listeners, scrypt password hashing, no default admin
✅ Database optional (app runs fully without it)
✅ Remote Mac deployment via `aiprivatesearch.app`

Known open items (see `sys-aips-todo.md`): development-mode security bypasses (`NODE_ENV=development` is the installer default), some API routes without CSRF/session checks, and a licence device-limit gap in the customer manager.

---

## Near-Term Roadmap

- Security hardening: remove development-mode bypasses, add session and CSRF checks to remaining API routes
- Benchmark quality: real prompt token counts, a scorer model separate from the answering model
- Installer: release the launcher wait-for-servers change and rebuild the DMG
- Documentation clean-up: archive stale historical docs

---

## Multi-App Architecture

```
aiprivatesearchweb          → Public marketing site and installer
aiprivatesearch             → Core search application (this repo)
aiprivatesearchcustmgr      → Customer registration, licensing, payments
```

Config flows: `aiprivatesearchcustmgr` manages licenses → `aiprivatesearch` validates them against the customer manager.
