-- 04  Give `searches-testresults` its own AUTO_INCREMENT id.
--     Until v22.48 a transfer copied `searches`.id into `searches-testresults`, so its ids repeat
--     the `searches` ids (and may not be unique). From v22.48 the transfer does not copy id, so
--     `searches-testresults`.id must be AUTO_INCREMENT. This script renumbers every row 1..N
--     and makes id an AUTO_INCREMENT primary key. Nothing in the app uses these id values
--     (the analysis pages identify runs by TestCode, model, PcCode and CreatedAt).
-- MySQL / MariaDB. ALTER TABLE cannot be rolled back: the backup below is the way back.
-- Safe to run more than once (it renumbers again).

-- 1. Look at the table as it is now (id column and keys).
SHOW CREATE TABLE `searches-testresults`;
SELECT COUNT(*) AS n_rows, COUNT(DISTINCT id) AS distinct_ids, MIN(id) AS min_id, MAX(id) AS max_id
FROM `searches-testresults`;

-- 2. Backup (a full copy; drop it yourself once you are satisfied).
DROP TABLE IF EXISTS `searches-testresults-bak-04`;
CREATE TABLE `searches-testresults-bak-04` AS SELECT * FROM `searches-testresults`;
SELECT COUNT(*) AS rows_backed_up FROM `searches-testresults-bak-04`;

-- 3. Replace id with a new AUTO_INCREMENT primary key, numbered in the order MySQL reads the rows.
--    (Dropping id also drops a primary key that consisted of id.)
ALTER TABLE `searches-testresults` DROP COLUMN `id`;
ALTER TABLE `searches-testresults` ADD COLUMN `id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST;

-- 4. Check: ids are 1..N and unique, and id shows AUTO_INCREMENT.
SELECT COUNT(*) AS n_rows, COUNT(DISTINCT id) AS distinct_ids, MIN(id) AS min_id, MAX(id) AS max_id
FROM `searches-testresults`;
SHOW CREATE TABLE `searches-testresults`;
