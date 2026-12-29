-- 04  Only needed if a transfer fails with "`searches-testresults`.id is not AUTO_INCREMENT".
--     From v22.48 a transfer does not copy `searches`.id; `searches-testresults` gives each row
--     its own id, so its id column must be AUTO_INCREMENT. MySQL / MariaDB.

-- 1. Look at the id column and the keys.
SHOW CREATE TABLE `searches-testresults`;

-- 2. If id is NOT a key yet, make it the primary key first (fails if id has duplicate values;
--    then run step 2b instead):
-- ALTER TABLE `searches-testresults` ADD PRIMARY KEY (`id`);

-- 2b. If id has duplicates (rows copied from `searches` more than once), renumber every row:
-- ALTER TABLE `searches-testresults` DROP COLUMN `id`;
-- ALTER TABLE `searches-testresults` ADD COLUMN `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST;

-- 3. Make id AUTO_INCREMENT (use the same type SHOW CREATE TABLE shows, e.g. INT or BIGINT).
--    New rows then continue after the highest existing id.
-- ALTER TABLE `searches-testresults` MODIFY `id` INT NOT NULL AUTO_INCREMENT;

-- 4. Check.
SHOW CREATE TABLE `searches-testresults`;
