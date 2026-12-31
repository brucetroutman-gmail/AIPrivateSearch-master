# AIPrivateSearch HIPAA & PII Posture

**Version**: 22.60

---

## Important Disclaimer

> AIPrivateSearch is **not certified or assessed as HIPAA-compliant**, and nothing in this document is legal or compliance advice. It lists technical facts about how the software handles data, and gaps that a covered entity or business associate would need to address with its own risk analysis. Do not describe the product as "HIPAA-compliant".

---

## What HIPAA Requires

HIPAA applies when an organisation handles **Protected Health Information (PHI)** as a **Covered Entity** (provider, health plan, clearinghouse) or **Business Associate**. Using software that runs locally does not by itself make a deployment compliant. The Security Rule expects, among other things:

| Requirement | Description |
|-------------|-------------|
| Access controls | Unique user IDs, authentication, automatic logoff |
| Audit controls | Record and review activity in systems that hold PHI |
| Integrity and transmission security | Protect PHI from improper change; protect it in transit |
| Encryption (addressable) | Encrypt PHI at rest and in transit, or document an alternative |
| Risk analysis | Documented, periodic security risk analysis |
| Business Associate Agreement (BAA) | Required between a Covered Entity and a vendor that handles PHI for it |
| Breach notification | Documented process for notifying affected parties |

---

## Technical facts (v22.00)

### Data handling
- **Local processing.** Document conversion, embedding, retrieval, AI answers and scoring run on the user's machine through Ollama (`http://localhost:11434`) and local embedding models. The embedding service is configured not to download remote models (`allowRemoteModels = false`).
- **Loopback binding.** The backend and frontend listen on `127.0.0.1` only (v21.88). Other hosts on the network cannot connect to them.
- **No document or query content is sent to custmgr or any AI service** by the application code I reviewed.
- Model weights are downloaded from the Ollama registry by `ollama pull` (`start.sh`, Models page). That transfer carries model names, not user content.

### What leaves the machine
| Destination | When | Data |
|-------------|------|------|
| custmgr (`https://custmgr.aiprivatesearch.com`) | Activation (`register-device`) | Licensed email, device UUID, device name (includes serial number, computer name, hardware model, CPU, RAM, macOS version), PC code, public IP when found |
| custmgr | Licence status checks (`validate-device`) | Licensed email, device UUID, device name |
| Remote MySQL test database | Only when logged in as the tester account (`adm-prem-test@a.com`) on a machine licensed to the tester customer, and only when `DB_*` settings exist in `.env-aips` | Test results from the test harness pages: prompts, answers, retrieved chunks, scores, model settings, user email, hardware info (`routes/database.mjs`) |
| `iodd.com` | Only when the user opens the Group member profile page | The member email in the URL |
| Ollama registry | When models are pulled | Model names |

Interactive searches and the Benchmark use the local store, not the remote database (`docs/aips-tester-setup.md`). The Test menu and `/api/database/*` are refused for any other account. The tester gate is a convenience control, not a security boundary: the database credentials are in `.env-aips` on each tester machine.

Do not run the tester account, or the remote test database, with PHI.

### What is stored locally (all under `/Users/Shared/AIPrivateSearch/`)
| Data | Location | Notes |
|------|----------|-------|
| Source documents, converted text, embeddings | `sources/` | Plaintext files |
| Users and sessions | `data/users.json`, `data/sessions.json` | Passwords hashed with scrypt (salted); legacy SHA-256 hashes are upgraded at next login. Sessions stored as plain JSON |
| Search log | `logs/YYYY-MM-DD-log.json` | **Contains the full query text and the model's answer**, user email, session ID, hardware info, scores (`SearchLogger`; written by every AI Search and Exact Search request since v22.49, and by Benchmark and Test Collections runs). Exact Search entries hold the first three matching excerpts, which contain document text |
| Activity log (breadcrumbs) | `logs/breadcrumbs.log` | Off by default (**Options → Enable Activity Logging**, a per-browser setting). When on: user email, page, action and error details; last 2000 lines kept |
| Error log, server/installer/Ollama logs | `logs/` | The search error log records the query text and model with each error. The System Logs viewer redacts tokens and passwords but not content |
| Benchmark / recommender data | `recommender/recommender-<PcCode>.json` | Aggregates only: scores, resident memory and settings per model and collection. No prompts or answers |
| Licence | `config/app.json` (`customerEmail`) | |

Users can delete collections and documents in the app. There is no single "delete all my data" flow, and the logs above are not deleted with a collection.

### Access control
- Email + password login (salted scrypt hashes; 5 failed attempts per email lock that email for 15 minutes); session token in `localStorage`. Sessions are an idle timeout of `bearer-token-timeout` (3600 s in the shipped config): unused sessions expire, active ones are extended. There is no screen lock.
- Roles (admin, searcher) and tiers hide menu items in the browser. Since v22.02 the data routes require a logged-in session, state-changing requests need a CSRF token, and requests from other web origins are refused, whatever `NODE_ENV` is. Exceptions: opening a document (`GET /api/documents/:collection/:filename[/view]`) needs no session, so any process on the machine can read a document if it knows the collection and file name; see `sys-aips-security.md` for the full list.
- Search activity is logged with user email, but there is no audit log of document views, uploads or deletions.

### Not present
- Encryption of application data at rest (rely on FileVault or equivalent disk encryption; the remote MySQL server is configured outside this app).
- Application-level audit trail of PHI access.
- Idle timeout or automatic logoff.
- A BAA template, documented breach-notification procedure or risk assessment (organisational items, outside the code).

---

## PII

PII is covered by laws such as CCPA, GDPR and state privacy statutes, depending on where users are.

**Facts**
- Document content is processed on the device.
- The app stores account emails in `data/users.json` and the licensed email in `app.json`; custmgr also holds the licensed email, device identifiers and public IP (see the table above).
- The search log stores query text, which may itself contain personal data.
- No third-party analytics or advertising scripts were found in the client code. One page (Group member profile) contacts `iodd.com` (above), and the CSP also permits `iodd.com` for styles, images and frames.

**Open items**
- Privacy policy (`privacy-policy.html`): confirm it matches the table above, including the custmgr data and the search-log contents.
- No documented data-deletion or right-to-erasure process.

---

## Considerations for a healthcare deployment

These are suggestions for the deploying organisation, not a statement of what makes a deployment compliant.

1. Enable full-disk encryption (FileVault) on every machine holding `/Users/Shared/AIPrivateSearch/`.
2. Keep the machine single-user, with an OS account password and automatic screen lock; the app has no idle logoff of its own.
3. Do not use the tester account or a remote test database with real patient data.
4. Decide how long search logs are kept and how they are deleted; the app does not rotate or delete them (I found no rotation code).
5. Do a documented risk analysis and, if the vendor would handle PHI, put a BAA in place. The application code sends no document content to the vendor, but sends the device and licence data above.
6. For a formal position, ask a qualified HIPAA compliance adviser.

---

## What to tell healthcare customers

**Can say (technical facts):**
- "Documents, searches and AI answers are processed on your computer; the application servers accept connections from that computer only."
- "The software contacts the vendor's licence server with your licence email and device identifiers."
- "The software has not been assessed for HIPAA compliance."

**Do not say:**
- "HIPAA-compliant" or "HIPAA-certified".
- "Fully secure".
- That no data ever leaves the machine. The licence calls above do.

---

## Summary

| Standard | Current status |
|----------|----------------|
| HIPAA | Not assessed. Local processing and loopback binding reduce exposure; no application-level encryption at rest, audit trail or idle logoff. |
| PII (general) | Document content stays local; account, licence and device data are held locally and by custmgr. Privacy policy and deletion process need review. |
| GDPR | No documented erasure process; see PII open items. |
