-- 01  Rename the old test categories in `searches-testresults`.
--     'Performance Tests Local Model Only' -> 'ND-001-Baseline-Small Models'
--     'A-002 Baseline'                     -> 'D-001-Baseline-Small Models'
-- Run this BEFORE 03 (03 deletes every category that does not start with ND-001 or D-001).
-- Keeps a full copy of the table first. MySQL / MariaDB.

-- 1. Preview: rows per category now.
SELECT TestCategory, COUNT(*) AS n_rows
FROM `searches-testresults`
GROUP BY TestCategory
ORDER BY TestCategory;

-- 2. Backup (a full copy; drop it yourself once you are satisfied).
--    CREATE TABLE commits on its own, so it comes before the transaction.
DROP TABLE IF EXISTS `searches-testresults-bak-01`;
CREATE TABLE `searches-testresults-bak-01` AS SELECT * FROM `searches-testresults`;
SELECT COUNT(*) AS rows_backed_up FROM `searches-testresults-bak-01`;

-- 3. Rename.
START TRANSACTION;

UPDATE `searches-testresults`
SET TestCategory = 'ND-001-Baseline-Small Models'
WHERE TestCategory = 'Performance Tests Local Model Only';

UPDATE `searches-testresults`
SET TestCategory = 'D-001-Baseline-Small Models'
WHERE TestCategory = 'A-002 Baseline';

-- 4. Check, then COMMIT (or ROLLBACK if the counts look wrong).
SELECT TestCategory, COUNT(*) AS n_rows
FROM `searches-testresults`
GROUP BY TestCategory
ORDER BY TestCategory;

COMMIT;
-- ROLLBACK;
