 
 
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import loggerPkg from '../../../shared/utils/logger.mjs';
const { logger } = loggerPkg;
import { rateLimit } from '../middleware/auth.mjs';
import { getPool, getDbSettingsStatus } from '../lib/db.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// The remote test DB settings come only from /Users/Shared/AIPrivateSearch/.env-aips-db, a file the
// owner gives each tester machine (see lib/db.mjs).
const DB_NOT_CONFIGURED = 'Database not configured: add the .env-aips-db file you were given to /Users/Shared/AIPrivateSearch/ (it must contain DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME and DB_PASSWORD)';

// Is the tester's .env-aips-db in place? Used by the Test menu to fail at once with a warning.
// (Mounted behind the tester check, so only a tester session on a licensed machine gets here.)
router.get('/status', rateLimit(60, 60000), (req, res) => {
  const status = getDbSettingsStatus();
  res.json({ success: true, configured: status.configured, missing: status.missing, message: status.configured ? null : DB_NOT_CONFIGURED });
});

router.post('/save', rateLimit(50, 60000), async (req, res) => {
  let connection;
  let retries = 3;
  
  while (retries > 0) {
    try {
      if (!getPool()) {
        return res.status(500).json({ success: false, error: DB_NOT_CONFIGURED });
      }
      
      const data = req.body;
      logger.log('Database save request received');
      logger.log('CreatedAt value:', data.CreatedAt);
      
      connection = await getPool().getConnection();
    
    const insertQuery = `
      INSERT INTO searches (
        TestCode, TestCategory, TestDescription, UserEmail, PcCode, PcCPU, PcGraphics, PcRAM, PcOS, CreatedAt, SourceType, CollectionName, SystemPrompt, SystemPromptText, Prompt, OriginalPrompt, QueryWasImproved, DetectedQueryType,
        \`ModelName-search\`, \`ModelContextSize-search\`, \`ModelTemperature-search\`, \`ModelTopK-search\`, \`ModelTokenLimit-search\`,
        \`Duration-search-s\`, \`Load-search-ms\`, \`EvalTokensPerSecond-ssearch\`, \`Answer-search\`, FullPrompt, \`Chunks-search\`,
        \`ResidentMB-search\`, \`LoadedContext-search\`, \`ModelDigest-search\`,
        \`ModelName-score\`, \`ModelContextSize-score\`, \`ModelTemperature-score\`, \`ModelTokenLimit-score\`,
        \`Duration-score-s\`, \`Load-score-ms\`, \`EvalTokensPerSecond-score\`,
        AccurateScore, RelevantScore, OrganizedScore, \`WeightedScore-pct\`, SimilarityScore
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const similarityScore = (() => {
      try {
        const chunks = JSON.parse(data['Chunks-search']);
        if (!Array.isArray(chunks) || chunks.length === 0) return null;
        return Math.max(...chunks.map(c => c.similarity ?? 0)) * 100;
      } catch { return null; }
    })();

    const values = [
      data.TestCode || '',
      data.TestCategory || 'User Selected Test',
      data.TestDescription || null,
      data.UserEmail || null,
      data.PcCode || null,
      data.PcCPU || null,
      data.PcGraphics || null,
      data.PcRAM || null,
      data.PcOS || null,
      data.CreatedAt ? data.CreatedAt.substring(0, 19).replace('T', ' ') : null,
      data.SourceType || null,
      data.CollectionName || null,
      data.SystemPrompt || null,
      data.SystemPromptText || null,
      data.Prompt || null,
      data.OriginalPrompt || null,
      (data.QueryWasImproved ? 1 : 0),
      data.DetectedQueryType || null,
      data['ModelName-search'] || null,
      data['ModelContextSize-search'] || null,
      data['ModelTemperature-search'] || null,
      data['ModelTopK-search'] || null,
      data['ModelTokenLimit-search'] || null,
      data['Duration-search-s'] || null,
      data['Load-search-ms'] || null,
      data['EvalTokensPerSecond-ssearch'] || null,
      data['Answer-search'] || null,
      data.FullPrompt || null,
      data['Chunks-search'] || null,

      data['ResidentMB-search'] ?? null,
      data['LoadedContext-search'] ?? null,
      data['ModelDigest-search'] || null,

      data['ModelName-score'] || null,
      data['ModelContextSize-score'] || null,
      data['ModelTemperature-score'] || null,
      data['ModelTokenLimit-score'] || null,
      data['Duration-score-s'] || null,
      data['Load-score-ms'] || null,
      data['EvalTokensPerSecond-score'] || null,
      data.AccurateScore || null,
      data.RelevantScore || null,
      data.OrganizedScore || null,
      data['WeightedScore-pct'] || null,
      similarityScore
    ];
    
      logger.log('Executing query with', values.length, 'parameters');
      const [result] = await connection.execute(insertQuery, values);
      
      logger.log('Database save successful, insertId:', String(result.insertId));
      res.json({ success: true, insertId: result.insertId });
      return; // Success, exit retry loop
      
    } catch (error) {
      retries--;
      logger.error('Database save error - Message:', error.message);
      logger.error('Database save error - Code:', error.code);
      
      if (connection) {
        connection.release();
        connection = null;
      }
      
      // If connection reset and retries left, try again
      if (error.code === 'ECONNRESET' && retries > 0) {
        logger.log('Retrying database save, attempts left:', retries);
        await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second
        continue;
      }
      
      // Final error response
      res.status(500).json({ success: false, error: error.message, code: error.code });
      return;
    } finally {
      if (connection) connection.release();
    }
  }
});

// Get all test data for analysis
router.get('/tests', rateLimit(20, 60000), async (req, res) => {
  let connection;
  let retries = 3;
  while (retries > 0) {
    try {
      if (!getPool()) {
        return res.status(500).json({ success: false, error: DB_NOT_CONFIGURED });
      }
      connection = await getPool().getConnection();
      const [rows] = await connection.execute(
        'SELECT * FROM `searches-testresults` ORDER BY CreatedAt DESC'
      );
      return res.json({ success: true, tests: rows });
    } catch (error) {
      retries--;
      logger.error('Database query error:', error.message);
      if (connection) { connection.release(); connection = null; }
      if (error.code === 'ECONNRESET' && retries > 0) {
        logger.log('Retrying query, attempts left:', retries);
        await new Promise(resolve => setTimeout(resolve, 1000));
        continue;
      }
      return res.status(500).json({ success: false, error: error.message });
    } finally {
      if (connection) connection.release();
    }
  }
});

// Get distinct TestCategory + PcCode combos from searches
router.get('/searches-filter-options', rateLimit(20, 60000), async (req, res) => {
  let connection;
  try {
    if (!getPool()) return res.status(500).json({ success: false, error: DB_NOT_CONFIGURED });
    connection = await getPool().getConnection();
    const [categories] = await connection.execute('SELECT DISTINCT TestCategory FROM `searches` WHERE TestCategory IS NOT NULL ORDER BY TestCategory');
    const [pcCodes] = await connection.execute('SELECT DISTINCT PcCode FROM `searches` WHERE PcCode IS NOT NULL ORDER BY PcCode');
    return res.json({ success: true, categories: categories.map(r => r.TestCategory), pcCodes: pcCodes.map(r => r.PcCode) });
  } catch (error) {
    logger.error('Filter options error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  } finally {
    if (connection) connection.release();
  }
});

// What a transfer would do, so the page can ask before replacing anything.
router.get('/transfer-preview', rateLimit(20, 60000), async (req, res) => {
  let connection;
  try {
    if (!getPool()) return res.status(500).json({ success: false, error: DB_NOT_CONFIGURED });
    const { testCategory, pcCode } = req.query;
    if (!testCategory || !pcCode) return res.status(400).json({ success: false, error: 'testCategory and pcCode are required' });
    connection = await getPool().getConnection();
    const [[fromSearches]] = await connection.execute(
      'SELECT COUNT(*) AS n FROM `searches` WHERE TestCategory = ? AND PcCode = ?', [testCategory, pcCode]);
    const [[inResults]] = await connection.execute(
      'SELECT COUNT(*) AS n FROM `searches-testresults` WHERE TestCategory = ? AND PcCode = ?', [testCategory, pcCode]);
    return res.json({ success: true, toMove: Number(fromSearches.n), toReplace: Number(inResults.n) });
  } catch (error) {
    logger.error('Transfer preview error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  } finally {
    if (connection) connection.release();
  }
});

// Columns copied by a transfer: every column of `searches` except its auto-increment id,
// so `searches-testresults` numbers its own rows and its ids never follow (or collide with) the
// ids in `searches` (which can restart at 1 after a TRUNCATE). Read from the schema, so a column
// added to both tables is picked up without a code change.
async function transferColumns(connection) {
  const [rows] = await connection.execute(
    `SELECT TABLE_NAME AS t, COLUMN_NAME AS c, EXTRA AS extra
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('searches', 'searches-testresults')`
  );
  const cols = (table) => rows.filter(r => r.t === table);
  const resultsId = cols('searches-testresults').find(r => r.c === 'id');
  if (resultsId && !/auto_increment/i.test(resultsId.extra || '')) {
    throw new Error('`searches-testresults`.id is not AUTO_INCREMENT, so rows cannot get their own ids; run tools/sql/04-testresults-own-ids.sql first');
  }
  const inResults = new Set(cols('searches-testresults').filter(r => !/auto_increment/i.test(r.extra || '')).map(r => r.c));
  const toCopy = cols('searches').filter(r => !/auto_increment/i.test(r.extra || '')).map(r => r.c);
  // A column that `searches-testresults` lacks would be dropped silently; refuse instead.
  const missing = toCopy.filter(name => !inResults.has(name));
  if (missing.length) throw new Error(`\`searches-testresults\` is missing column(s) ${missing.join(', ')}; add them before transferring`);
  const shared = toCopy;
  if (shared.length === 0) throw new Error('`searches` and `searches-testresults` have no columns in common');
  const bad = shared.find(name => !/^[A-Za-z0-9_-]+$/.test(name));
  if (bad) throw new Error(`Unexpected column name "${bad}" in the test tables`);
  return shared.map(name => `\`${name}\``).join(', ');
}

// Transfer searches → searches-testresults for a given TestCategory + PcCode
router.post('/transfer-to-testresults', rateLimit(10, 60000), async (req, res) => {
  let connection;
  try {
    if (!getPool()) return res.status(500).json({ success: false, error: DB_NOT_CONFIGURED });
    const { testCategory, pcCode } = req.body;
    if (!testCategory || !pcCode) return res.status(400).json({ success: false, error: 'testCategory and pcCode are required' });
    connection = await getPool().getConnection();
    await connection.beginTransaction();
    const [del] = await connection.execute(
      'DELETE FROM `searches-testresults` WHERE TestCategory = ? AND PcCode = ?',
      [testCategory, pcCode]
    );
    const columns = await transferColumns(connection);
    const [ins] = await connection.execute(
      `INSERT INTO \`searches-testresults\` (${columns}) SELECT ${columns} FROM \`searches\` WHERE TestCategory = ? AND PcCode = ?`,
      [testCategory, pcCode]
    );
    const [del2] = await connection.execute(
      'DELETE FROM `searches` WHERE TestCategory = ? AND PcCode = ?',
      [testCategory, pcCode]
    );
    await connection.commit();
    logger.log(`Transfer: deleted ${del.affectedRows} from testresults, inserted ${ins.affectedRows}, removed ${del2.affectedRows} from searches for ${testCategory} / ${pcCode}`);
    return res.json({ success: true, deleted: del.affectedRows, inserted: ins.affectedRows, removed: del2.affectedRows });
  } catch (error) {
    if (connection) await connection.rollback();
    logger.error('Transfer error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  } finally {
    if (connection) connection.release();
  }
});

export default router;