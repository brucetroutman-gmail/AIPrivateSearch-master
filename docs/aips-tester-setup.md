# Tester setup

All testers share one login: **`adm-prem-test@a.com`**. Being the tester is decided at login, from
that email alone. There is no tester setting and no stored flag.

- Logged in as `adm-prem-test@a.com` on a machine licensed to the customer account
  `bonnie.troutman@gmail.com`: the account acts as an **admin** on the **premium** tier, plus the
  **Test** menu and the remote test database.
- Logged in as anyone else, including other admins: no Test menu, and every `/api/database/*`
  call is refused (HTTP 403).
- On a machine licensed to any other customer, logging in as `adm-prem-test@a.com` is refused.

This is a convenience gate for a trusted group, not a security boundary: the database settings
sit in `.env-aips` on each tester's machine, and each tester is the administrator of their own
install.

## One-time setup on each tester machine

1. **Activate** the machine with the customer email `bonnie.troutman@gmail.com`. This registers
   the device under her customer account in custmgr and creates the machine's own admin login.
2. **Database connection.** Copy the `.env-aips-db` file you were given to
   `/Users/Shared/AIPrivateSearch/.env-aips-db` (same folder as `.env-aips`). Nothing else: the
   app adds the settings to `.env-aips` when the tester logs in.
3. **Create the tester account.** Log in as the machine's admin, open **Manage → User Management**,
   and add the user `adm-prem-test@a.com` with the shared tester password. Role and tier do not
   matter; the app always treats this account as admin + premium + tester.
4. **Log in** as `adm-prem-test@a.com`. The five `DB_*` lines are added to `.env-aips` (no restart
   needed), the Test menu appears and test results are saved to the remote DB.

The `.env-aips-db` file has five lines. It is kept out of git (`.gitignore`) and is handed to each
tester by the owner; keep it private (the app writes it and `.env-aips` with mode 600):

```
DB_HOST=...
DB_PORT=3306
DB_DATABASE=...
DB_USERNAME=...
DB_PASSWORD=...
```

## How the database connection follows the login

| Login | What happens to the `DB_*` lines in `.env-aips` |
|---|---|
| `adm-prem-test@a.com` | Added from `.env-aips-db` if missing (or if its values changed) |
| Any other user | Removed, unless a tester session is still active (then they stay until the next other login) |

- The settings are never removed unless `.env-aips-db` exists and is complete, so they can always
  be restored. The `.env-aips-db` file itself is never changed or deleted by the app.
- To stop using the remote DB on a machine: delete its `.env-aips-db` and log in once as a normal
  user after the tester session ends. The `DB_*` lines then stay (nothing to restore them from), so
  also delete them from `.env-aips` by hand.
- Without the DB settings the tester account still logs in and sees the Test menu, but saving
  results fails with `Database not configured (...)`.

## Licence check

- Checked at login and on every request for the remote test DB (cached for 5 minutes).
- If custmgr cannot be reached, a machine that passed the check within the last hour keeps working.
  A refusal from custmgr (device not registered, other customer) is never excused.
- A refused login says why, for example
  `this machine is not licensed to the tester customer account (bonnie.troutman@gmail.com)`.
- The two emails are constants: the tester email in
  `server/s01_server-first-app/lib/auth/testerAccount.mjs`, the customer email in
  `server/s01_server-first-app/lib/licensing/testerLicense.mjs`.
- Every tester machine counts as a device on bonnie's licence in custmgr.

## Notes

- The tester account is an admin, so it also sees the admin-only **Transfer to Test Results**
  link, which deletes rows from `searches` after copying them.
- Interactive searches and the Benchmark always use the local store, never the remote DB.
- `TESTER_EMAIL` and `TESTER_PASSWORD` lines in `.env-aips` (used by v21.92–v21.99) are no
  longer read and can be deleted.
