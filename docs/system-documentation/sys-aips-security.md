# AIPrivateSearch Security Guide

**Version**: 22.02

---

## Security Model

AIPrivateSearch is a single-machine, local-first application. Search, embedding and AI generation run on the device (Ollama at `http://localhost:11434`). The backend and the frontend listen on `127.0.0.1` only (since v21.88), so other hosts on the network cannot reach them.

What leaves the machine is listed in `sys-aips-licensing.md` (licence calls to custmgr) and `sys-aips-hipaa.md`. In short: licence validation calls, and the optional remote test database for the tester account.

Since v22.02 almost every API route needs a session, a CSRF token for state-changing methods, and an allowed origin. A few routes remain open by design (see [Request protection](#request-protection) and [Known gaps](#known-gaps)). Do not expose the ports to a network, for example by adding a reverse proxy, without first closing those gaps.

---

## Authentication

### Accounts and passwords
- Users are stored in `/Users/Shared/AIPrivateSearch/data/users.json`; sessions in `/Users/Shared/AIPrivateSearch/data/sessions.json`.
- Login is email + password (`POST /api/auth/login`). After 5 failed logins for one email within 15 minutes, further attempts for that email get HTTP 429 until the window passes (see [Login throttle](#login-throttle)).
- Passwords are hashed with **scrypt** (N=16384, r=8, p=1, random 16-byte salt per password). The stored value carries its parameters: `scrypt$N$r$p$<salt>$<hash>` (`lib/auth/passwordHasher.mjs`). Comparison is timing-safe.
- Accounts created before v21.87 hold an unsalted SHA-256 digest. It is still accepted at login and rewritten as scrypt on the first successful login.
- Session lifetime comes from `bearer-token-timeout` (seconds) in `config/app.json`. If the value is missing or invalid, session creation fails with an error; there is no default. The timeout is an idle timeout: `validateSession` extends a session to a full timeout once less than half remains, so long runs (Benchmark All) keep working, while unused sessions still expire.

### First admin (activation)
- There is no built-in default admin account. The old default account was removed.
- On licence activation (`license-activation.html`) the user enters an admin email and a password of at least 8 characters. The page calls `POST /api/auth/create-and-login-admin`.
- That endpoint accepts requests from loopback addresses only, requires an explicit valid `subscriptionTier`, and creates the admin. If the email already exists, the password must match; the endpoint never returns a session for an existing account without it.
- The unauthenticated `debug-users` and `create-test-admin` endpoints were removed (v21.85).

### Page-load flow
1. `common.js` runs on DOMContentLoaded.
2. `AuthUtils` reads `sessionId` from `localStorage`.
3. The session is validated with `GET /api/auth/me` and `Authorization: Bearer <sessionId>`.
4. If invalid, the user is sent to `user-management.html` (the login page). After login the user returns to the page they came from, or to `index.html` (home).
5. If valid, role, tier and tester flag are loaded and menu visibility is applied.

### Server-side session middleware
`middleware/authMiddleware.mjs` provides:
- `requireAuth` (imported as `requireSession` in `server.mjs` and the route files): reads the Bearer token, calls `userManager.validateSession`, sets `req.user`. Returns 401 for a missing, unknown or expired session.
- `requireRole([...])`: 403 unless `req.user.userRole` or `subscriptionTier` matches.
- `requireTester`: 403 unless `req.user.tester === true` and the tester licence check passes (see Tester account).

### Where each is applied
| Route | Protection |
|-------|------------|
| `/api/auth/register`, `/logout`, `/me`, `/users` (list, update, delete) | session (`requireAuth`); admin checks inside the handler |
| `/api/auth/login`, `/create-and-login-admin` | public; login throttle applies; the second is loopback-only |
| `/api/system-logs/*` | session + admin role |
| `/api/database/*` | CSRF + session + tester (`requireTester`) |
| `/api/subscription/*`, `/api/tier-access/check-access`, `/access-matrix` | session |
| `/api/search`, `/api/models`, `/api/recommender/*`, `/api/search-feedback` | origin + CSRF (state-changing) + session (`requireAuth` in `middleware/auth.mjs`) |
| `/api/multi-search/*`, `/api/sentence-transformers/*`, `/api/search-logs`, `GET /api/error-log`, `/api/documents/*`, `GET /api/breadcrumbs` and `/download`, `POST /api/save-test-results`, `GET /api/test-results` | session (`documents`: except the two GET document routes below) |
| `DELETE /api/error-log`, `DELETE /api/breadcrumbs`, `PUT /api/config/:filename` | session + admin role (`requireRole(['admin'])`) |
| `POST /api/config/subscription-tier` | session; only the logged-in user's own tier is accepted (403 otherwise) |
| `GET /api/documents/:collection/:filename` and `/view` | no session (links open in a new tab and cannot send headers); loopback only |
| `GET /api/config/*`, `GET /api/tier-access/config`, `/api/licensing/*`, `/api/device-licensing/*`, `POST /api/breadcrumbs/crumb` and `/report`, `GET /api/csrf-token`, `/api/version`, `/api/system-info` | open by design (needed before login or by the server's own flows) |

---

## Request protection

Applied to every `/api` request through `app.use('/api', validateOrigin, validateCSRFToken)` in `server.mjs`. Nothing depends on `NODE_ENV`; there are no development-mode bypasses.

| Control | Behaviour |
|---------|-----------|
| Origin check (`validateOrigin`, `middleware/auth.mjs`) | Allows `http://localhost` and `http://127.0.0.1` on the frontend and backend ports from `app.json`. A request with no `Origin` header is allowed. Others get 403 "Forbidden origin". |
| CSRF (`middleware/csrf.mjs`) | Required on POST/PUT/PATCH/DELETE. Token from `GET /api/csrf-token`, sent in `X-CSRF-Token` (or body `_csrf`). Every issued token is valid 1 hour (several tabs work); at most 5000 are kept. Missing, unknown or expired gives 403 "CSRF token missing", "invalid" or "expired". Not keyed by IP. |
| Session | `requireAuth` / `requireAdminAuth` need `Authorization: Bearer <sessionId>`; admin also needs `userRole` admin. `x-api-key`, `API_KEY` and `ADMIN_KEY` are no longer used. |
| Client | `shared/utils/apiConfig.js` wraps `window.fetch` on every page: calls to `API_BASE_URL/api/` get `Authorization` (when logged in) and, for state-changing methods, `X-CSRF-Token`. A 403 "CSRF token..." is retried once with a fresh token. |

### Login throttle
`lib/auth/loginThrottle.mjs`: 5 failed logins for one email within 15 minutes, further attempts for that email are refused with HTTP 429 "Too many failed logins for this account. Try again in N minute(s)." until the window passes. A successful login clears the count. State is in memory (cleared on server restart). Applies to `POST /api/auth/login` and the existing-account branch of `create-and-login-admin`.

---

## Authorization: tiers and roles

### Tiers
| Tier | Name | Notes |
|------|------|-------|
| 1 | Standard | Search, scoring, collections |
| 2 | Premium | Adds model management, config editing, document index editing |
| 3 | Professional | Full access |

The tier comes from the customer record in custmgr at activation (see `sys-aips-licensing.md`).

### Roles
| Role | Description |
|------|-------------|
| admin | User Management plus everything the tier allows |
| searcher | Search and collections; no User Management |

New users created by an admin get the admin's tier.

### Client-side gating
- Menu items start hidden. `tierAccessManager.js` loads `config/tier-access.json` (through `/api/config/tier-access.json`) and shows or hides elements by CSS class for the user's tier and role.
- If `tier-access.json` cannot be loaded, the manager throws and access is denied (fails closed). It no longer falls back to allowing everything.
- The **Test** menu is shown only to a tester session (`userIsTester` set at login from `user.tester`). It is not tier-based.
- This gating is UX only. It is not a security boundary: most feature routes are not tier-checked on the server.

### Tester account
- The shared tester login is `adm-prem-test@a.com`. Tester status is decided at login from the email alone; there is no setting or stored flag (`lib/auth/testerAccount.mjs`). The session acts as admin + premium + tester.
- Login as that account is refused unless this machine's licence validates for the tester customer account (5-minute cache, 1-hour grace if custmgr is unreachable; see `sys-aips-licensing.md`). `/api/database/*` re-checks the licence.
- This is a convenience gate for a trusted group, not a security boundary. The remote DB credentials sit in `.env-aips` on each tester machine and each tester administers their own install. See `docs/aips-tester-setup.md`.

---

## Fail-fast behaviour (v21.84)

Silent fallbacks were replaced with hard errors where a fallback could weaken a control or hide a fault. Examples: missing `bearer-token-timeout`, missing ports in `app.json` (`AppConfig`), an explicit `subscriptionTier` required at activation, and `tier-access.json` load failure.

---

## Input validation

- Dynamic data is rendered with `textContent` or DOM creation. The remaining `innerHTML` uses are static strings or go through `secure-html.js` / `domSanitizer.js`; the ESLint `no-unsanitized` rules flag new ones.
- File paths from requests go through `validatePath` (`lib/utils/pathValidator.mjs`) and `secureFs` (`lib/utils/secureFileOps.mjs`), which reject `..`, absolute paths and control characters.
- Document upload: 10 MB limit per file; the server checks content by extension (JSON must parse; CSV/TSV must have consistent columns; MD/TXT must be non-empty). There is no MIME-type allow-list.
- Request bodies: JSON limit 10 MB.

### HTTP headers
The server sets a Content-Security-Policy (`default-src 'self'`, `script-src 'self' 'unsafe-inline'`, `connect-src` limited to self, `localhost:11434` and `iodd.com`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy`. CORS allows only `localhost` / `127.0.0.1` on the configured frontend and backend ports. `validateOrigin` enforces the origin allow-list on every `/api` request.

---

## Rate limiting

In-memory, per client IP and route (`middleware/auth.mjs`).

| Endpoint | Limit |
|----------|-------|
| `POST /api/search` | 30 req / 60 s |
| `GET /api/models` | 10 req / 60 s |
| `POST /api/recommender/record` | 120 req / 60 s |
| `POST /api/database/save` | 50 req / 60 s |
| `GET /api/database/tests`, `/searches-filter-options` | 20 req / 60 s |
| `POST /api/database/transfer-to-testresults` | 10 req / 60 s |

Failed logins are throttled per email (see [Login throttle](#login-throttle)); this is separate from the table above.

---

## Logging and secrets

- Session tokens are no longer logged. The **System Logs** viewer (`/api/system-logs`, admin only, read-only, tail of files in `/Users/Shared/AIPrivateSearch/logs`) redacts Bearer tokens, session IDs, passwords/hashes, API keys and tokens before returning lines (v21.89). Redaction is pattern-based; older log lines may contain other sensitive text.
- Session lookups (`userManager.validateSession`) no longer log user emails or ids (v22.02).
- `.env-aips` lives at `/Users/Shared/AIPrivateSearch/.env-aips`, outside the repo. `.gitignore` excludes `.env` and `.env-aips`.
- The installer no longer writes database or default-admin credentials into `.env-aips`. Database settings are added by hand, only for tester machines (`tools/testdb.sh`).
- No credentials are hardcoded in source.

---

## ESLint security hooks

`setup-hooks.sh` writes `.git/hooks/pre-commit`, which runs `security/lint.sh` (ESLint with the security plugins) and `security/security-check.sh`. A commit is blocked if either fails. Rules cover `eval`, unsanitized DOM injection, non-literal `fs` paths, hardcoded secrets and similar patterns. Details are in `security/SECURITY_README.md` and `security/SECURITY_ESLINT_GUIDE.md`.

```bash
./setup-hooks.sh                       # once per clone
ls .git/hooks/pre-commit               # verify
npm run lint:security                  # run on demand
```

---

## Known gaps

These are open. They are mitigated mainly by the loopback-only binding. Closed in v22.02: `NODE_ENV=development` bypasses, unauthenticated config/documents/search-logs/error-log/breadcrumbs/multi-search/sentence-transformers routes, and unauthenticated tier change.

| Gap | Detail |
|-----|--------|
| Document view/raw GET routes | `GET /api/documents/:collection/:filename` and `/view` need no session (links open in a new tab). Any local process can read documents through them. Loopback only. |
| Unauthenticated breadcrumb write | `POST /api/breadcrumbs/crumb` has no session check (origin + CSRF only). |
| Tester gate is not a boundary | See Tester account. |
| Sample accounts in the repo (owner decision) | The tracked `data/users.json` contains five sample accounts (including `adm-std@a.com`, an admin) with password `123`, kept deliberately during testing. Remove them before release to customers. `start.sh` copies the file to `/Users/Shared/AIPrivateSearch/data/` when no `users.json` exists there. Whether the installer ships or seeds this file was not verified. |
| Sessions in a flat JSON file | Not suitable for concurrent multi-user use. |
| CSRF tokens and login throttle in memory | Cleared on server restart. |
| CSP allows `'unsafe-inline'` scripts | Required by current pages. |
| No MFA or password reset | |
| Dev script `test-query-intelligence.mjs` | `server/s01_server-first-app/test-query-intelligence.mjs` calls `/api/search` and no longer works without a session and CSRF token. |

---

## Reporting vulnerabilities

1. Do not open a public GitHub issue.
2. Email the development team directly.
3. Include a description, reproduction steps and potential impact.
4. Allow reasonable time for a fix before public disclosure.
