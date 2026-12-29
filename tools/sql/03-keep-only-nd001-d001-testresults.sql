-- 03  In `searches-testresults`, delete every row whose category does NOT start with
--     'ND-001' or 'D-001' (rows with no category are deleted too).
-- Run 01 FIRST, or the old 'Performance Tests Local Model Only' and 'A-002 Baseline' rows are lost.
-- Keeps a full copy of the table first. MySQL / MariaDB.

-- 1. Preview: what will be KEPT and what will be DELETED.
SELECT
  CASE WHEN TestCategory LIKE 'ND-001%' OR TestCategory LIKE 'D-001%' THEN 'keep' ELSE 'DELETE' END AS action,
  TestCategory,
  COUNT(*) AS n_rows
FROM `searches-testresults`
GROUP BY action, TestCategory
ORDER BY action, TestCategory;

-- 2. Backup (a full copy; drop it yourself once you are satisfied).
--    CREATE TABLE commits on its own, so it comes before the transaction.
DROP TABLE IF EXISTS `searches-testresults-bak-03`;
CREATE TABLE `searches-testresults-bak-03` AS SELECT * FROM `searches-testresults`;
SELECT COUNT(*) AS rows_backed_up FROM `searches-testresults-bak-03`;

-- 3. Delete. (TestCategory IS NULL is listed on its own: NOT LIKE on NULL matches nothing.)
START TRANSACTION;

DELETE FROM `searches-testresults`
WHERE TestCategory IS NULL
   OR (TestCategory NOT LIKE 'ND-001%' AND TestCategory NOT LIKE 'D-001%');

-- 4. Check (only ND-001... and D-001... should remain), then COMMIT (or ROLLBACK).
SELECT TestCategory, COUNT(*) AS n_rows
FROM `searches-testresults`
GROUP BY TestCategory
ORDER BY TestCategory;

COMMIT;
-- ROLLBACK;
