# Tester setup

Step-by-step instructions to send to testers: [aips-tester-instructions.md](aips-tester-instructions.md). This page is the owner's reference for how the tester account works.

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
   `/Users/Shared/AIPrivateSearch/.env-aips-db` (same folder as `.env-aips`). No restart is needed.
   Do not put `DB_*` lines in `.env-aips`; the app ignores them.
3. **Create the tester account.** Log in as the machine's admin, open **Manage → User Management**,
   and add the user `adm-prem-test@a.com` with the shared tester password. Role and tier do not
   matter; the app always treats this account as admin + premium + tester.
4. **Log in** as `adm-prem-test@a.com`. The Test menu appears and test results are saved to the
   remote DB.

The `.env-aips-db` file has five lines. It is kept out of git (`.gitignore`) and is handed to each
tester by the owner; keep it private (`chmod 600` it). The app only reads it:

```
DB_HOST=...
DB_PORT=3306
DB_DATABASE=...
DB_USERNAME=...
DB_PASSWORD=...
```

## Where the database settings come from

- Only from `/Users/Shared/AIPrivateSearch/.env-aips-db`. The app reads it the first time a test
  result is saved, and again on each later save while it is missing or incomplete, so you can add
  the file while the app is running.
- `DB_*` lines in `.env-aips` or the environment are ignored. Remove any old ones from `.env-aips`.
- Without the file (or with fewer than the five lines) the tester account still logs in and sees the
  Test menu, but saving results fails with `Database not configured: add the .env-aips-db file you
  were given to /Users/Shared/AIPrivateSearch/ ...`.
- While the tester account is logged in and `.env-aips-db` is missing or incomplete, every Test menu item (and any Test page opened directly) stops at once with a message that says to add the file. Nothing is run first. Other accounts are not affected.
- To stop using the remote DB on a machine, delete or rename `.env-aips-db`.
- Only a tester session on a licensed machine can use the database routes, whatever is in the file.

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
  link. Test runs are saved to `searches`; the Analyze pages read only `searches-testresults`.
  A transfer **replaces**: for the chosen Test Category and PcCode it deletes every row already
  in `searches-testresults`, copies the `searches` rows (without their id; `searches-testresults`
  numbers its own rows) and deletes them from `searches`. It asks first and shows both counts.
  To keep earlier results, run new tests under a new Test Category (for example `D-002 …`).
- Interactive searches and the Benchmark always use the local store, never the remote DB.
- `TESTER_EMAIL` and `TESTER_PASSWORD` lines in `.env-aips` (used by v21.92–v21.99) are no
  longer read and can be deleted.
