import crypto from 'crypto';
import { secureLog } from '../../../shared/utils/logger.mjs';

// CSRF protection for state-changing requests (POST, PUT, PATCH, DELETE).
//
// A page gets a token from GET /api/csrf-token and sends it back in the X-CSRF-Token header
// (shared/utils/apiConfig.js does this for every API call). A page on another site cannot read the
// token (CORS blocks the response), so it cannot forge a request that passes this check.
//
// Every issued token stays valid until it expires, so several open tabs each keep working. There
// is no development-mode bypass: a missing, unknown or expired token is always refused.

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_TOKENS = 5000;             // bound memory; oldest tokens are dropped first
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const csrfTokens = new Map(); // token -> expiry time

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function generateCSRFToken(req, res, next) {
  const token = generateToken();
  csrfTokens.set(token, Date.now() + TOKEN_TTL_MS);
  while (csrfTokens.size > MAX_TOKENS) {
    csrfTokens.delete(csrfTokens.keys().next().value);
  }
  req.csrfToken = token;
  next();
}

export function validateCSRFToken(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const submitted = req.headers['x-csrf-token'] || (req.body && req.body._csrf);
  if (!submitted || typeof submitted !== 'string') {
    secureLog.error('CSRF token missing for', req.method, req.originalUrl);
    return res.status(403).json({ error: 'CSRF token missing' });
  }
  const expires = csrfTokens.get(submitted);
  if (!expires) {
    secureLog.error('CSRF token invalid for', req.method, req.originalUrl);
    return res.status(403).json({ error: 'CSRF token invalid' });
  }
  if (Date.now() > expires) {
    csrfTokens.delete(submitted);
    secureLog.error('CSRF token expired for', req.method, req.originalUrl);
    return res.status(403).json({ error: 'CSRF token expired' });
  }
  next();
}

// Drop expired tokens every 5 minutes.
setInterval(() => {
  const now = Date.now();
  for (const [token, expires] of csrfTokens) {
    if (now > expires) csrfTokens.delete(token);
  }
}, 5 * 60 * 1000).unref();
