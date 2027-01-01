-- 05  Rename the second "D-003 Baseline" run (v22.61, expected-grade scores) to "D-004 Baseline" in `searches`.
--     Only rows from the Mac mini (PcCode G934T7) created on or after 2027-01-01 15:00 are changed:
--     42 rows, ids 172-213. The first D-003 run (v22.60) is only in `searches-testresults`; it is not touched.
--     Run this BEFORE transferring: a transfer of "D-003 Baseline" would replace the first D-003 run in
--     `searches-testresults` with these rows.
--     Keeps a full copy of the table first. MySQL / MariaDB.

-- 1. Preview: the rows that will change (expect 42, ids 172-213).
SELECT TestCategory, PcCode, COUNT(*) AS n_rows, MIN(id), MAX(id), MIN(CreatedAt), MAX(CreatedAt)
FROM `searches`
WHERE TestCategory = 'D-003 Baseline' AND PcCode = 'G934T7' AND CreatedAt >= '2027-01-01 15:00:00'
GROUP BY TestCategory, PcCode;

-- 2. Backup (a full copy; drop it yourself once you are satisfied).
--    CREATE TABLE commits on its own, so it comes before the transaction.
DROP TABLE IF EXISTS `searches-bak-05`;
CREATE TABLE `searches-bak-05` AS SELECT * FROM `searches`;
SELECT COUNT(*) AS rows_backed_up FROM `searches-bak-05`;

-- 3. Rename.
START TRANSACTION;

UPDATE `searches`
SET TestCategory = 'D-004 Baseline'
WHERE TestCategory = 'D-003 Baseline' AND PcCode = 'G934T7' AND CreatedAt >= '2027-01-01 15:00:00';

-- 4. Check (expect D-004 Baseline 42 and no D-003 Baseline), then COMMIT (or ROLLBACK if the counts look wrong).
SELECT TestCategory, PcCode, COUNT(*) AS n_rows
FROM `searches`
GROUP BY TestCategory, PcCode
ORDER BY TestCategory;

COMMIT;
-- ROLLBACK;
