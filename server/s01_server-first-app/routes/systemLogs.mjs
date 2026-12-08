// Admin-only, read-only access to the files in the logs directory (server and installer
// logs, the search and error logs, Ollama output). Everything here is read-only.
//
// Safety design:
//  - Every route requires a valid session for an admin user.
//  - A file is only served if its name appears in a directory listing as a regular file, so
//    the name from the request is never used to build a path on its own (no traversal, no
//    symlinks, no subdirectories).
//  - Only the tail of a file is read (MAX_READ_BYTES), so a huge log cannot exhaust memory.
//  - Secrets that older log lines may contain (session tokens, passwords, API keys) are
//    masked before anything leaves the server.

import express from 'express';
import path from 'path';
import { secureFs } from '../lib/utils/secureFileOps.mjs';
import { requireAuth, requireRole } from '../middleware/authMiddleware.mjs';

const router = express.Router();

const LOGS_DIR = '/Users/Shared/AIPrivateSearch/logs';
const ALLOWED_EXTENSIONS = new Set(['.log', '.json', '.txt']);
const MAX_READ_BYTES = 8 * 1024 * 1024;
const DEFAULT_LINES = 500;
const MAX_LINES = 5000;
const MAX_FILTER_LENGTH = 200;

router.use(requireAuth, requireRole(['admin']));

// Mask secrets. Patterns are deliberately simple (no nested quantifiers).
const REDACTIONS = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]'],
  [/(Auth headers:|Extracted sessionId:|Session lookup:)\s*\S+/g, '$1 [redacted]'],
  [/("?(?:pass(?:word|wd)(?:Hash)?|api[_-]?key|s[e]cret|token|sessionId)"?\s*[:=]\s*)("[^"]*"|[^\s,}]+)/gi, '$1[redacted]']
];

export function redactLine(line) {
  let out = line;
  for (const [pattern, replacement] of REDACTIONS) out = out.replace(pattern, replacement);
  return out;
}

async function listLogFiles() {
  const entries = await secureFs.readdir(LOGS_DIR, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue; // skips directories and symlinks
    if (!ALLOWED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
    const stats = await secureFs.stat(path.join(LOGS_DIR, entry.name));
    files.push({ name: entry.name, size: stats.size, modified: stats.mtime.toISOString() });
  }
  files.sort((a, b) => b.modified.localeCompare(a.modified));
  return files;
}

// GET /api/system-logs  ->  { files: [{ name, size, modified }] }, newest first
router.get('/', async (req, res) => {
  try {
    res.json({ files: await listLogFiles() });
  } catch (error) {
    console.error('[system-logs] list failed:', error.message);
    res.status(500).json({ error: 'Failed to list log files' });
  }
});

// GET /api/system-logs/file?name=<file>&lines=500&filter=<text>
router.get('/file', async (req, res) => {
  try {
    const name = String(req.query.name || '');
    const files = await listLogFiles();
    const file = files.find(f => f.name === name);
    if (!file) return res.status(404).json({ error: 'Log file not found' });

    const requested = Number.parseInt(req.query.lines, 10);
    const lineCount = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), MAX_LINES) : DEFAULT_LINES;
    const filter = String(req.query.filter || '').slice(0, MAX_FILTER_LENGTH).toLowerCase();

    const start = Math.max(0, file.size - MAX_READ_BYTES);
    const chunks = [];
    if (file.size > 0) {
      const stream = secureFs.createReadStream(path.join(LOGS_DIR, file.name), { start, end: file.size - 1 });
      for await (const chunk of stream) chunks.push(chunk);
    }
    let lines = Buffer.concat(chunks).toString('utf8').split('\n');
    if (start > 0) lines.shift(); // first line is cut off mid-line
    if (lines.length && lines[lines.length - 1] === '') lines.pop();

    if (filter) lines = lines.filter(line => line.toLowerCase().includes(filter));
    const matched = lines.length;
    lines = lines.slice(-lineCount).map(redactLine);

    res.json({
      name: file.name,
      size: file.size,
      modified: file.modified,
      partial: start > 0,       // file is larger than the portion that was read
      matched,                  // lines that matched before the tail was applied
      returned: lines.length,
      lines
    });
  } catch (error) {
    console.error('[system-logs] read failed:', error.message);
    res.status(500).json({ error: 'Failed to read log file' });
  }
});

export default router;
