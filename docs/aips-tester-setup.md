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
2. **Database connection.** Put the five `DB_*` lines in `/Users/Shared/AIPrivateSearch/.env-aips`
   (`tools/testdb.sh on /path/to/db.env`) and restart with **Start App**.
3. **Create the tester account.** Log in as the machine's admin, open **Manage → User Management**,
   and add the user `adm-prem-test@a.com` with the shared tester password. Role and tier do not
   matter; the app always treats this account as admin + premium + tester.
4. **Log in** as `adm-prem-test@a.com`. The Test menu appears and test results are saved to the
   remote DB.

The DB settings file has five lines and is kept out of git:

```
DB_HOST=...
DB_PORT=3306
DB_DATABASE=...
DB_USERNAME=...
DB_PASSWORD=...
```

## Switching the database connection on and off

| Goal | Command | Then |
|---|---|---|
| Stop using the remote DB | `tools/testdb.sh off` | Start App |
| Use it again | `tools/testdb.sh on` | Start App |
| Check the state (values are never shown) | `tools/testdb.sh status` | |

Without the DB settings the tester account still logs in and sees the Test menu, but saving
results fails with `Database not configured`.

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
