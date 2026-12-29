# One-off SQL for the remote test database

Run in a MySQL client connected with the `.env-aips-db` settings, in this order (04 can run any time, before the next transfer):

| File | What it does |
|---|---|
| `01-rename-testresults-categories.sql` | In `searches-testresults`: `Performance Tests Local Model Only` → `ND-001 Baseline-Small Models`, `A-002 Baseline` → `D-001 Baseline-Small Models` |
| `02-delete-all-searches.sql` | Empties `searches` with TRUNCATE, so its id restarts at 1 (not undoable except from the backup) |
| `03-keep-only-nd001-d001-testresults.sql` | Deletes every `searches-testresults` row whose category does not start with `ND-001` or `D-001` |
| `04-testresults-own-ids.sql` | Renumbers `searches-testresults` 1..N and makes its `id` an AUTO_INCREMENT primary key, so it stops repeating `searches` ids. ALTER TABLE: not undoable except from the backup |

Each script previews the rows it will change, makes a full backup table (`…-bak-01` to `…-bak-04`), changes the rows inside a transaction, shows the result and then commits (02 uses TRUNCATE, which cannot be rolled back). To stop before the commit, run it statement by statement and use `ROLLBACK` instead of `COMMIT`. Drop the backup tables when you are satisfied.

Update the app to v22.48 or later before the next transfer: from v22.48 a transfer no longer copies `searches`.id, so the two tables number their rows independently.
