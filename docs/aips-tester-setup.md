# Tester setup

Testers share one login, the **tester account**: `adm-prem-test@a.com`, an **admin** on the
**premium** tier that also carries the **tester** flag. Logging in as it gives the normal admin and
premium features **plus** the **Test** menu and the remote test database. Logged in as anyone
else, including other admins, the Test menu is hidden and every `/api/database/*` call is refused
(HTTP 403).

The tester account is a **user under the customer account `bonnie.troutman@gmail.com`**. Every
tester machine is licensed to that customer. The tester account can log in only on a machine whose
device licence custmgr validates for bonnie's customer account (the same check the rest of the app
uses). On a machine licensed to any other customer, the login is refused and the remote DB stays
unavailable, even if the tester settings are present. Once logged in, the Test menu and the
remote DB are available straight away.

This is a convenience gate for a trusted group, not a security boundary: the database settings
sit in `.env-aips` on each tester's machine, and each tester is the administrator of their own
install.

## What the tester settings file contains

One file, kept out of git, handed to each tester. Seven lines:

```
DB_HOST=...
DB_PORT=3306
DB_DATABASE=...
DB_USERNAME=...
DB_PASSWORD=...
TESTER_EMAIL=adm-prem-test@a.com
TESTER_PASSWORD=...     # the shared tester login password
```

The account is always created as admin + premium + tester; those three are not settings.

## Turn tester access on (each tester machine)

```
tools/testdb.sh on /path/to/tester.env
```

Then restart with **Start App**. On startup the server creates the tester account if it does not
exist and activates it. Log in on **User Management** with `TESTER_EMAIL` and `TESTER_PASSWORD`.
The Test menu appears and test results are saved to the remote DB.

## Switch back and forth

| Goal | Command | Then |
|---|---|---|
| Stop using the DB and hide the Test menu | `tools/testdb.sh off` | Start App |
| Use it again | `tools/testdb.sh on` | Start App |
| Check the state (values are never shown) | `tools/testdb.sh status` | |

`off` comments the seven lines out instead of deleting them. On the next start the server
deactivates the tester account. Changing `TESTER_EMAIL` or `TESTER_PASSWORD` and restarting
retires the old tester account or updates its password. If the account is edited in User
Management (role or tier), the next start restores admin + premium.

To use your own account again, log out and log in as yourself. The Test menu disappears.

## First-time activation on a tester machine

1. Activate the machine with the customer email `bonnie.troutman@gmail.com` (this registers the
   device under her customer account in custmgr and creates the machine's own admin login).
2. Put the tester settings in place: `tools/testdb.sh on tester.env`.
3. Restart with Start App. The server creates the tester account `adm-prem-test@a.com`.
4. Log in as `adm-prem-test@a.com` with the shared tester password.

## Licence check

- Checked at login, on activation, and on every request for the remote test DB (the status is
  cached for 5 minutes, so this adds no delay).
- If custmgr cannot be reached, a machine that passed the check within the last hour keeps working.
  A refusal from custmgr (device not registered, other email) is never excused.
- A refused login says why, for example
  `this machine is not licensed to the tester customer account (bonnie.troutman@gmail.com)`.
- The customer email is a constant in `server/s01_server-first-app/lib/licensing/testerLicense.mjs`.
- Every tester machine counts as a device on bonnie's licence in custmgr.

## Notes

- If a plain account with the tester email already exists on a machine, the server adopts it as
  the tester account (admin, premium, tester flag, shared password) at the next start.
- The tester flag cannot be set through the app's HTTP API. Only the server's startup step writes it.
- The tester account is an admin, so it also sees the admin-only **Transfer to Test Results**
  link, which deletes rows from `searches` after copying them.
- The password rule for this account is only "not empty", so a short shared password works. A
  short password protects an admin account on every tester machine, so choose accordingly.
- Interactive searches and the Benchmark always use the local store, never the remote DB.
