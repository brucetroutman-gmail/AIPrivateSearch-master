 
 
import loggerPkg from '../../../shared/utils/logger.mjs';
const { secureLog } = loggerPkg;
import { requireAuth as requireSession } from './authMiddleware.mjs';
import { AppConfig } from '../lib/utils/appConfig.mjs';

// Rate limiting store
const rateLimitStore = new Map();

// Clean up old rate limit entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, data] of rateLimitStore.entries()) {
    if (now - data.resetTime > 300000) { // 5 minutes
      rateLimitStore.delete(key);
    }
  }
}, 300000);

// Rate limiting middleware
export function rateLimit(maxRequests = 100, windowMs = 60000) {
  return (req, res, next) => {
    const clientIP = req.ip || req.connection?.remoteAddress || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const key = `${clientIP}:${req.route?.path || req.path}`;
    
    let rateLimitData = rateLimitStore.get(key);
    
    if (!rateLimitData || now - rateLimitData.resetTime > windowMs) {
      rateLimitData = { count: 0, resetTime: now };
    }
    
    rateLimitData.count++;
    rateLimitStore.set(key, rateLimitData);
    
    if (rateLimitData.count > maxRequests) {
      // secureLog sanitizes all inputs to prevent log injection
      secureLog.error('Rate limit exceeded for IP:', clientIP);
      return res.status(429).json({ error: 'Too many requests' });
    }
    
    next();
  };
}

// Authentication. These used to check an x-api-key header that no client sends, and passed every
// request when NODE_ENV=development (the installed default). They now require a logged-in session
// (Authorization: Bearer <sessionId>), whatever NODE_ENV is.
export function requireAuth(req, res, next) {
  return requireSession(req, res, next);
}

export function requireAdminAuth(req, res, next) {
  return requireSession(req, res, () => {
    if (req.user && req.user.userRole === 'admin') return next();
    secureLog.error('Admin access denied for user:', req.user?.email || 'unknown');
    return res.status(403).json({ error: 'Admin access required' });
  });
}

// Combined auth with rate limiting
export function requireAuthWithRateLimit(maxRequests = 100, windowMs = 60000) {
  return [rateLimit(maxRequests, windowMs), requireAuth];
}

export function requireAdminAuthWithRateLimit(maxRequests = 50, windowMs = 60000) {
  return [rateLimit(maxRequests, windowMs), requireAdminAuth];
}

// Origins of this app: the frontend and backend ports from app.json, on localhost and 127.0.0.1.
let allowedOriginsCache = null;
export function getAllowedOrigins() {
  if (!allowedOriginsCache) {
    const { frontend, backend } = AppConfig.getPorts();
    allowedOriginsCache = new Set([frontend, backend].flatMap(port => [
      `http://localhost:${port}`,
      `http://127.0.0.1:${port}`
    ]));
  }
  return allowedOriginsCache;
}

// Refuse requests sent by pages from any other origin. Always enforced (it used to run only when
// NODE_ENV=production, with ports 3000/3001 that the app does not use). Requests without an Origin
// header (same-origin GETs, opening a document link, curl on this machine) are allowed.
export function validateOrigin(req, res, next) {
  const origin = req.headers.origin;
  if (origin && !getAllowedOrigins().has(origin)) {
    secureLog.error('Invalid origin:', origin);
    return res.status(403).json({ error: 'Forbidden origin' });
  }
  next();
}
