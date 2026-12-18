# AIPrivateSearch Licensing System

**Version**: 22.21

---

## Overview

Licensing is device-based. The app registers the computer with **custmgr** (`https://custmgr.aiprivatesearch.com`, set in `config/app.json` under `custmgr`) and checks it afterwards. The result decides the subscription tier given to the first admin account. Tier and role then control which features and menus a user sees.

- **custmgr** (cloud): customer accounts, tier, device registration. Its code is not in this repo.
- **aiprivatesearch** (local): device identity, calls to custmgr, tier gating in the browser.

The custmgr host and protocol must be present in `app.json`. If they are missing the licence client refuses to start (no default).

---

## Subscription Tiers

| Tier | Name | Price | Computers | Key Features |
|------|------|-------|-----------|-------------|
| 1 | Standard | $49/yr | 1 | Search, scoring, collections, admin + searcher roles |
| 2 | Premium | $199/yr | 5 | + Model management, config editing, doc index editing |
| 3 | Professional | $2,999 one-time | Unlimited | Full access, all features |

Prices and computer counts are taken from `tier-access.json`; custmgr is the authority for what a customer actually has.

---

## Roles

| Role | Description |
|------|-------------|
| admin | User management + all tier features |
| searcher | Search and collections only |

User type is tier + role: `standard-admin`, `premium-searcher`, `professional-admin`, and so on.

---

## Device identity

| Value | How it is built |
|-------|-----------------|
| `deviceUuid` | MD5 of macOS `IOPlatformUUID` + serial number (`ioreg`). Fallback: MD5 of hostname + platform + arch. |
| `deviceName` | `Serial-ComputerName-HWModel-CPU-RAM GB-macOS version`. Fallback: hostname-platform-arch. |
| `pcCode` | First 3 + last 3 characters of the serial number, upper case (example `C02D6R`). Fallback: first 6 characters of the hostname. |

---

## Activation and validation

### Activation (first time)
1. A computer with no stored customer email reports `requiresActivation`. The home page (`index.html`) then shows **Activate (60-day free trial)**. The trial itself is handled by custmgr.
2. `license-activation.html` asks for the licence email, an admin password (8+ characters) and a confirmation.
3. The page calls `POST /api/licensing/activate`. The server calls custmgr `POST /api/licensing/register-device` (5 s timeout) with `email`, `deviceUuid`, `deviceName`, `pcCode` and, when it can be found, the public IP as `ipAddress`.
4. On success the licensed email is saved as `customerEmail` in `app.json`, and the tier from custmgr is returned (default 1 if absent).
5. The page calls the loopback-only `POST /api/auth/create-and-login-admin` with the email, password and the licensed tier. This creates the first admin (or logs in if the email already exists and the password matches) and returns a session.
6. The browser goes to the home page.

If registration succeeds but the admin account cannot be created, the page shows the error. It does not fall back to a default account.

### Validation (status checks)
- `GET /api/licensing/status` calls custmgr `POST /api/licensing/validate-device` with `email` (the stored `customerEmail`), `deviceUuid` and `deviceName`. Timeout is 1 s.
- Result is `{ valid, email, tier }` on success, or `{ valid: false, reason }`. A failed network call returns reason `Validation failed: ...`.
- The server caches a valid status for 5 minutes. The browser (`license-checker.js`) caches the status it receives for 72 hours.
- If the status endpoint itself fails, the server returns `{ valid: false, fallback: true }` and the home page tells the user the server is not responding.
- If the browser cannot reach the backend at all, `license-checker.js` (since v22.02) returns `{ valid: false, fallback: true, reason: 'Server not responding' }` and does not cache it, so the next check asks again. It used to return `valid: true`, tier 1 and cache that for 72 hours. The home page detects `fallback` and shows the "server is not responding" message. The base URL comes from `window.API_BASE_URL` (no `localhost:3001` default); `license-activation.html` loads `apiConfig.js` and uses it too.
- There is no multi-day offline grace period for the app as a whole. The only grace period is the tester gate's 1 hour (below).

### Other licence endpoints
| Endpoint | Purpose |
|----------|---------|
| `GET /api/licensing/status` | Validate this device |
| `POST /api/licensing/activate` | Register this device (body: `email`) |
| `GET /api/licensing/system-info` | `deviceUuid` and `deviceName` |
| `POST /api/licensing/refresh` | No-op, kept for compatibility |

`/api/device-licensing/*` is an alias for the same router. These routes have no session check.

---

## Tier gating

### Where the tier comes from
- At activation, the tier returned by custmgr is stored on the first admin account.
- Users added later in User Management get the creating admin's tier.
- I found no code that updates existing accounts when the customer's tier changes in custmgr (unverified for any external process).
- `subscription-tier` (1/2/3) in `app.json` is a separate server-side value used by `/api/subscription/*` and `AppConfig`. `POST /api/config/subscription-tier` needs a session and accepts only the logged-in user's own tier (403 otherwise). `/api/licensing/*` and `/api/device-licensing/*` stay open (needed before login) but get the origin check, and the POSTs need a CSRF token (see `sys-aips-security.md`).

### Client-side (UX only)
`tier-access.json` defines, per user type, which CSS classes to show or hide:

```json
"premium-admin": {
  "cssShow": [".admin-only", ".prem-only", ".menu-ai-search", ".menu-manage-models", ...],
  "cssHide": [".searcher-only", ".menu-test", ".pro-only"]
}
```

`tierAccessManager.js` loads the file through `/api/config/tier-access.json` and applies the rules on page load. If the file cannot be loaded the manager throws and access is denied; it does not fall back to allowing everything (v21.84).

The **Test** menu is not tier-based. It is shown only for the tester session (`userIsTester`, set at login). Every tier/role entry hides `.menu-test` except professional users, but `tierAccessManager.js` applies the tester rule last and overrides the lists.

### Feature gates
`featureGates` in `tier-access.json` give the minimum tier (and role) per feature; `checkFeatureAccess` in `tierAccessManager.js` evaluates them in the browser. Server routes do not check them, so they are UX controls.

```json
"featureGates": {
  "modify-doc-index":    { "requiredTier": 2 },
  "change-model-params": { "requiredTier": 2 },
  "change-score-model":  { "requiredTier": 2 },
  "manage-models":       { "requiredTier": 2 },
  "modify-config-files": { "requiredTier": 2 },
  "user-management":     { "requiredTier": 1, "requiredRole": "admin" },
  "full-menu-access":    { "requiredTier": 3 }
}
```

---

## Tester account licence rule

- `adm-prem-test@a.com` is the shared tester login. Being the tester is decided at login from that email.
- It may log in, and use the remote test database, only on a machine whose device licence custmgr validates for `bonnie.troutman@gmail.com` (`lib/licensing/testerLicense.mjs`).
- The check reuses the same licence client and its 5-minute cache. If custmgr cannot be reached, a machine that passed within the last hour keeps working. A refusal from custmgr (not registered, other customer) is never excused.
- A refused login shows the reason, for example `this machine is not licensed to the tester customer account`.
- This is a convenience gate, not a security boundary. Setup: `docs/aips-tester-setup.md`.

---

## Config files

### `app.json`
Location: `/Users/Shared/AIPrivateSearch/config/app.json` (runtime). Licensing-related keys:

```json
{
  "custmgr": { "host": "custmgr.aiprivatesearch.com", "protocol": "https" },
  "customerEmail": "<licensed email, written at activation>",
  "subscription-tier": 2,
  "bearer-token-timeout": 3600
}
```

The older `licensing` block (`custmgr-url`, `grace-period-days`, `refresh-interval-hours`) is not read by the code.

### `tier-access.json`
Runtime copy in the config location; template in `client/c01_client-first-app/config/`. Per user type it holds `tier`, `role`, `cssShow`, `cssHide`, `menuAccess`, `features`, `restrictions`, plus `featureGates` and `config.enabled`.

---

## What is sent to custmgr

| Call | Data |
|------|------|
| `register-device` | email, `deviceUuid`, `deviceName` (includes serial number and computer name), `pcCode`, public IP when available |
| `validate-device` | email, `deviceUuid`, `deviceName` |

No document content, queries or search results are sent. The device-registration console log lines include the same fields.

---

## Adding users (admin only)

1. Open **Manage → User Management** (admin role required).
2. Add a user with email, password and role (admin or searcher).
3. The new user gets the creating admin's tier.

The Standard tier is licensed for 1 computer, Premium for 5, Professional for unlimited. The local app contains no code that counts users or computers (unverified on the custmgr side).

---

## Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| Home page offers **Activate** | No `customerEmail` in `app.json` | Complete activation with the licence email |
| "The AIPrivateSearch server is not responding" | Backend not running, or status check failed | Start the app with Start App and reload |
| `valid: false`, reason `Validation failed: ...` | custmgr unreachable (1 s timeout) | Check the internet connection; retry |
| `valid: false`, reason `Device not registered` | Device not registered for this email | Activate again |
| Tester login refused | Machine not licensed to the tester customer | See `docs/aips-tester-setup.md` |
| Wrong menu items | Wrong tier/role on the account, or stale `tier-access.json` | Check the user in User Management; restart and hard-refresh |
| Menus fail to appear and an access-control error shows | `tier-access.json` could not be loaded | Fix the file or backend; the app fails closed |
