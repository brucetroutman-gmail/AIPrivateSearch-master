 
 
import dotenv from 'dotenv';
// Try multiple .env-aips locations
const envPaths = [
  '/Users/Shared/AIPrivateSearch/.env-aips',  // macOS
  '/webs/AIPrivateSearch/.env-aips',          // Ubuntu
  '.env'                                      // Local fallback
];
let envLoadedFrom = null;
for (const envPath of envPaths) {
  const loaded = dotenv.config({ path: envPath, quiet: true });
  if (loaded.error) {
    // A missing file is normal (the list covers several platforms); anything else is not.
    if (loaded.error.code !== 'ENOENT') console.error(`Could not read ${envPath}: ${loaded.error.message}`);
    continue;
  }
  envLoadedFrom = envPath;
  break; // first file found wins
}
if (!envLoadedFrom) {
  console.warn(`No .env-aips found (looked in: ${envPaths.join(', ')}). Continuing with the process environment only.`);
}
import express from 'express';
import cors from 'cors';
import path from 'path';
import searchRouter, { modelOnlyRouter } from './routes/search.mjs';
import multiSearchRouter from './routes/multiSearch.mjs';
import modelsRouter from './routes/models.mjs';
import databaseRouter from './routes/database.mjs';
import documentsRouter from './routes/documents.mjs';
import configRouter from './routes/config.mjs';
import sentenceTransformersRouter from './routes/sentenceTransformers.mjs';
import authRouter from './routes/auth.mjs';
import subscriptionRouter from './routes/subscription.mjs';
import testResultsRouter from './routes/testResults.mjs';
import tierAccessRouter from './routes/tierAccess.mjs';
import searchLogsRouter from './routes/searchLogs.mjs';
import systemLogsRouter from './routes/systemLogs.mjs';
import licensingRouter from './routes/device-licensing.mjs';
import membersRouter from './routes/members.mjs';
import breadcrumbsRouter from './routes/breadcrumbs.mjs';
import feedbackRouter from './routes/feedback.mjs';
import recommenderRouter from './routes/recommender.mjs';
import cookieParser from 'cookie-parser';
import { errorHandler } from './middleware/errorHandler.mjs';
import { generateCSRFToken, validateCSRFToken } from './middleware/csrf.mjs';
import { validateOrigin } from './middleware/auth.mjs';
import { requireAuth as requireSession, requireRole, requireTester } from './middleware/authMiddleware.mjs';

// Debug wrapper for validateOrigin
const debugValidateOrigin = (req, res, next) => {
  console.log('validateOrigin check:', req.headers.origin, req.headers.referer);
  validateOrigin(req, res, next);
};

import loggerPkg from '../../shared/utils/logger.mjs';
const { logger } = loggerPkg;

import { AppConfig } from './lib/utils/appConfig.mjs';
import { ErrorLogger } from './lib/utils/errorLogger.mjs';

// Capture crashes and unhandled async failures to the central error log
process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception:', err.message);
  ErrorLogger.log(err, { source: 'uncaughtException' });
});
process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  logger.error('Unhandled rejection:', err.message);
  ErrorLogger.log(err, { source: 'unhandledRejection' });
});

const app = express();

// Global request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
  next();
});

// Security headers
app.use((req, res, next) => {
  // Content Security Policy - more permissive for external links
  res.setHeader('Content-Security-Policy', 
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline'; " +
    "style-src 'self' 'unsafe-inline' https://iodd.com; " +
    "img-src 'self' data: https://iodd.com; " +
    "connect-src 'self' http://localhost:11434 https://iodd.com; " +
    "font-src 'self' https://iodd.com data:; " +
    "frame-src https://iodd.com; " +
    "object-src 'none'; " +
    "base-uri 'self'; " +
    "form-action 'self'"
  );
  
  // Additional security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  next();
});

// Load CORS origins from app.json config (fail-fast: no silent port defaults)
const { frontend: corsFrontendPort, backend: corsBackendPort } = AppConfig.getPorts();
const corsOrigins = [
  `http://localhost:${corsFrontendPort}`,
  `http://localhost:${corsBackendPort}`,
  `http://127.0.0.1:${corsFrontendPort}`,
  `http://127.0.0.1:${corsBackendPort}`
];

app.use(cors({
  origin: corsOrigins,
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// Every API request: refuse other origins, then require a CSRF token on state-changing methods.
// No NODE_ENV exceptions.
app.use('/api', validateOrigin, validateCSRFToken);

// Serve static files from client
app.use(express.static(path.join(process.cwd(), '../../client/c01_client-first-app')));

// Specific route for config-editor to preserve query parameters
app.get('/config-editor.html', (req, res) => {
  res.sendFile(path.join(process.cwd(), '../../client/c01_client-first-app/config-editor.html'));
});
app.get('/config-editor', (req, res) => {
  res.sendFile(path.join(process.cwd(), '../../client/c01_client-first-app/config-editor.html'));
});

// CSRF token endpoint
app.get('/api/csrf-token', generateCSRFToken, (req, res) => {
  res.json({ csrfToken: req.csrfToken });
});

// System info endpoint (no auth required)
app.get('/api/system-info', async (req, res) => {
  try {
    const { DeviceLicenseClient } = await import('./lib/licensing/device-license-client.mjs');
    const deviceClient = new DeviceLicenseClient();
    const systemInfo = await deviceClient.getSystemInfo();
    res.json(systemInfo);
  } catch (error) {
    res.status(500).json({ 
      systemInfo: { chip: 'Unknown', graphics: 'Unknown', ram: 'Unknown', os: 'Unknown' },
      pcCode: 'Unknown'
    });
  }
});

// Version endpoint (no auth required)
app.get('/api/version', async (req, res) => {
  try {
    const fs = await import('fs/promises');
    const packageJson = JSON.parse(await fs.readFile('../../package.json', 'utf8'));
    res.json({ version: packageJson.version });
  } catch (error) {
    res.status(500).json({ version: 'Unknown' });
  }
});

// Direct search logs test endpoint (no middleware)
app.get('/api/search-logs-direct', (req, res) => {
  console.log('Direct search logs endpoint hit!');
  res.json({ message: 'Direct search logs working', timestamp: new Date().toISOString() });
});

// Central error log endpoints: reading needs a session, clearing needs an admin.
app.get('/api/error-log', requireSession, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 200, 5000);
  res.json({ entries: ErrorLogger.getRecent(limit) });
});
app.delete('/api/error-log', requireSession, requireRole(['admin']), (req, res) => {
  const ok = ErrorLogger.clear();
  res.status(ok ? 200 : 500).json({ success: ok });
});

// Apply routes with specific middleware
app.use('/api/search', validateOrigin, validateCSRFToken, searchRouter);
// Plain model answer with no documents: tester pages only (Test-n-Save, Result Analyst).
app.use('/api/tester-model', validateOrigin, validateCSRFToken, requireSession, requireTester, modelOnlyRouter);
app.use('/api/multi-search', validateOrigin, requireSession, multiSearchRouter);
app.use('/api/models', validateOrigin, validateCSRFToken, modelsRouter);
// Remote test DB: only for a session of the tester account on a machine licensed to the tester customer.
app.use('/api/database', validateOrigin, validateCSRFToken, requireSession, requireTester, databaseRouter);
app.use('/api/documents', validateOrigin, documentsRouter);
app.use('/api/config', validateOrigin, configRouter);
app.use('/api/sentence-transformers', requireSession, sentenceTransformersRouter);
app.use('/api/auth', validateOrigin, authRouter);
app.use('/api/subscription', subscriptionRouter);
app.use('/api/tier-access', validateOrigin, tierAccessRouter);
// Search logs hold full queries and answers: session required.
app.use('/api/search-logs', requireSession, searchLogsRouter);
app.use('/api/system-logs', validateOrigin, systemLogsRouter);
app.use('/api/licensing', licensingRouter);
app.use('/api/device-licensing', licensingRouter);
app.use('/api/breadcrumbs', breadcrumbsRouter);
app.use('/api/search-feedback', validateOrigin, feedbackRouter);
app.use('/api/recommender', validateOrigin, validateCSRFToken, requireSession, recommenderRouter);
app.use('/api', membersRouter);
app.use('/api', testResultsRouter);

// Catch-all for unmatched API routes
app.use('/api/*', (req, res) => {
  console.log('Unmatched API route:', req.method, req.originalUrl);
  res.status(404).json({ error: 'API endpoint not found', path: req.originalUrl });
});

// Error handling middleware (must be last)
app.use(errorHandler);



// Load backend port from app.json config (fail-fast: no silent port defaults).
// An explicit PORT env var still overrides config when intentionally set.
const PORT = process.env.PORT || AppConfig.getPorts().backend;
// Listen on the loopback interface only. The app is single-machine: the frontend always calls
// http://localhost:<port>, so nothing legitimate reaches this server from another host, and
// binding to all interfaces would expose every endpoint to the local network.
const LISTEN_HOST = '127.0.0.1';
const server = app.listen(PORT, LISTEN_HOST, async () => {
  logger.log(`Server running on ${LISTEN_HOST}:${PORT}`);
  logger.log('Device-based licensing system ready');
});

server.on('error', (err) => {
  logger.error('Server error:', err.message);
  if (err.code === 'EADDRINUSE') {
    logger.error(`Port ${PORT} is already in use`);
  }
  process.exit(1);
});
