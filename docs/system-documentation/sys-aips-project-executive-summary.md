# AIPS Project Executive Summary

**Project**: AIPrivateSearch (AIPS)
**Repos**: aiprivatesearch v22.00 | aiprivatesearchcustmgr v2.06 | aiprivatesearchweb v1.60
**License**: CC BY-NC-ND | **Website**: AIPrivateSearch.com

---

## The Problem

Every time someone uses ChatGPT or a cloud search tool to find something in their documents, those files are uploaded to someone else's server. For a medical practice, a law firm, or anyone handling confidential information, that's an unacceptable risk.

Most professionals know they shouldn't be uploading patient records or client files to the cloud. But until now, the alternative was giving up the power of AI entirely.

---

## The Solution

AIPrivateSearch gives you AI-powered document search that runs entirely on your own computer. Your documents never leave your machine. Not to us, not to anyone.

The AI runs locally using open-source models. There's no cloud upload, no per-query fees, and no privacy trade-offs. You get the same intelligence as cloud AI tools — with zero data exposure.

---

## Who It's For

| Market | The Risk They Face |
|--------|-------------------|
| Medical practices | Patient records, clinical notes — HIPAA exposure if uploaded to cloud |
| Law firms | Client files, contracts — confidentiality obligations at risk |
| Professional services | Sensitive client and business documents |
| Family / personal | Financial records, medical history — data they don't want handed to tech companies |
| Research | Academic and proprietary materials |

---

## What It Does

**AIPrivateSearch** — the core product — gives users seven ways to search their documents:
- Exact methods: find specific phrases, rank documents by topic, search AI-generated index cards
- AI methods: semantic search, hybrid search, direct AI answers, AI document chat

All AI processing runs locally via Ollama. Internet is needed for installation, model downloads and licence validation.

**AI Scoring** evaluates response quality automatically — Accuracy, Relevance, and Organization — using a second local model. No external scoring service.

**Document Collections** let users organize their files, generate vector embeddings for semantic search (stored locally), and create AI-generated index cards per document. A per-collection Benchmark records the best context size, topK, temperature and token limit and uses them as that collection's search defaults. A model- and computer-aware recommender suggests which local models to use.

---

## The Full Suite

AIPrivateSearch is delivered as three applications:

```
User discovers product
        ↓
aiprivatesearchweb — marketing site
  "Your files never leave your computer"
  → Get Started (60-day free trial)
        ↓
aiprivatesearchcustmgr — licensing backend
  Customer registration, Stripe payments
  Device licensing, trial management
        ↓
aiprivatesearch — core search app
  Runs entirely on the user's machine
  No document content ever leaves
```

| App | Role |
|-----|------|
| `aiprivatesearch` | The product users interact with daily |
| `aiprivatesearchcustmgr` | Licensing, subscriptions, payments, device management |
| `aiprivatesearchweb` | Public-facing site, lead generation, registration entry point |

---

## Pricing

| Tier | Price | Computers | Key Features |
|------|-------|-----------|-------------|
| Standard | $49/yr | 1 | Search, scoring, collections |
| Premium | $199/yr | 5 | + Model management, config editing, doc index editing |
| Professional | $2,999 one-time | Unlimited | Full access, all features |

All tiers include a **60-day free trial** — users can search their own documents before paying anything.

---

## Why We Win

- **Your files never leave your computer** — the only AI search tool that can make this claim
- **No per-query cost** — local models mean no API fees, ever
- **Works offline for search** — documents and AI processing stay on the computer; internet is needed only for install, model downloads and licence validation
- **Model agnostic** — works with any Ollama-compatible model
- **7 search methods** — exact and AI methods in one platform
- **60-day free trial** — low barrier to try, high confidence to buy

---

## Current Status

| App | Version | Status |
|-----|---------|--------|
| aiprivatesearch | v22.00 | Production — all 7 search methods working; security hardening items open (see `sys-aips-todo.md`) |
| aiprivatesearchcustmgr | v2.06 | Production — Stripe sandbox tested, go-live checklist pending |
| aiprivatesearchweb | v1.60 | Production — marketing site live |

---

## Near-Term Roadmap

- custmgr go-live: Stripe production keys, live customer onboarding
- custmgr: enforce the per-customer device limit at device registration
- Security hardening: remove development-mode bypasses, add session/CSRF checks to remaining API routes
- Installer: release the launcher wait-for-servers change and rebuild the DMG
- Benchmark quality: real prompt token counts, separate scorer model
- HIPAA compliance hardening (encryption at rest, audit logs)

---

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Vanilla JS, HTML, CSS (no framework) |
| Backend | Node.js / Express (ES modules) |
| AI Models | Ollama (local, on-device) |
| Vector Search | SQLite (`embeddings.db` per collection) |
| Payments | Stripe |
| Database | MySQL (optional; test-harness pages only) |
| Platform | macOS (tested on macOS 14+) |
