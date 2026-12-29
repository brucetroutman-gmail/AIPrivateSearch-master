# One-off SQL for the remote test database

Run in a MySQL client connected with the `.env-aips-db` settings, in this order:

| File | What it does |
|---|---|
| `01-rename-testresults-categories.sql` | In `searches-testresults`: `Performance Tests Local Model Only` → `ND-001 Baseline-Small Models`, `A-002 Baseline` → `D-001 Baseline-Small Models` |
| `02-delete-all-searches.sql` | Deletes every row in `searches` |
| `03-keep-only-nd001-d001-testresults.sql` | Deletes every `searches-testresults` row whose category does not start with `ND-001` or `D-001` |

Each script previews the rows it will change, makes a full backup table (`…-bak-01`, `…-bak-02`, `…-bak-03`), changes the rows inside a transaction, shows the result and then commits. To stop before the commit, run it statement by statement and use `ROLLBACK` instead of `COMMIT`. Drop the backup tables when you are satisfied.
