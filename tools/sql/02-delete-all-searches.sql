-- 02  Delete EVERY row in `searches` (test runs not yet transferred to `searches-testresults`).
-- Keeps a full copy of the table first. MySQL / MariaDB.

-- 1. Preview: what will be deleted, per category and PC.
SELECT TestCategory, PcCode, COUNT(*) AS n_rows
FROM `searches`
GROUP BY TestCategory, PcCode
ORDER BY TestCategory, PcCode;

-- 2. Backup (a full copy; drop it yourself once you are satisfied).
--    CREATE TABLE commits on its own, so it comes before the transaction.
DROP TABLE IF EXISTS `searches-bak-02`;
CREATE TABLE `searches-bak-02` AS SELECT * FROM `searches`;
SELECT COUNT(*) AS rows_backed_up FROM `searches-bak-02`;

-- 3. Delete. (DELETE, not TRUNCATE, so it can be rolled back and the id counter is kept.)
START TRANSACTION;

DELETE FROM `searches`;

-- 4. Check (expect 0), then COMMIT (or ROLLBACK).
SELECT COUNT(*) AS rows_left FROM `searches`;

COMMIT;
-- ROLLBACK;
