# Tester setup

Testers share one login, the **tester account**. Logging in as it shows the **Test** menu and
makes the remote test database available. Logged in as anyone else, the Test menu is hidden and
every `/api/database/*` call is refused (HTTP 403).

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
TESTER_EMAIL=...        # the shared tester login (an email address)
TESTER_PASSWORD=...     # at least 8 characters
```

## Turn tester access on (each tester machine)

```
tools/testdb.sh on /path/to/tester.env
```

Then restart with **Start App**. On startup the server creates the tester account if it does not
exist and activates it. Then log in on **User Management** with `TESTER_EMAIL` and
`TESTER_PASSWORD`. The Test menu appears and test results are saved to the remote DB.

## Switch back and forth

| Goal | Command | Then |
|---|---|---|
| Stop using the DB and hide the Test menu | `tools/testdb.sh off` | Start App |
| Use it again | `tools/testdb.sh on` | Start App |
| Check the state (values are never shown) | `tools/testdb.sh status` | |

`off` comments the seven lines out instead of deleting them. On the next start the server
deactivates the tester account. Changing `TESTER_EMAIL` or `TESTER_PASSWORD` and restarting
retires the old tester account or updates its password.

To use your own account again, log out and log in as yourself. The Test menu disappears.

## Notes

- The tester email must not belong to an existing admin or searcher account. The server refuses
  to convert one and logs why.
- The **Transfer to Test Results** link is administrator-only, so it is hidden for the tester
  account. The endpoint behind it still accepts the tester account if called directly.
- Interactive searches and the Benchmark always use the local store, never the remote DB.
