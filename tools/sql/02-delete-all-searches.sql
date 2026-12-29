-- 02  Delete EVERY row in `searches` (test runs not yet transferred to `searches-testresults`)
--     and restart its id at 1.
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

-- 3. Empty the table and restart its id at 1. TRUNCATE cannot be rolled back: the backup above
--    is the only way back. Safe from v22.48, which no longer copies `searches`.id into
--    `searches-testresults` (update the app before the next transfer).
TRUNCATE TABLE `searches`;

-- 4. Check (expect 0 rows; the next saved run gets id 1).
SELECT COUNT(*) AS rows_left FROM `searches`;
