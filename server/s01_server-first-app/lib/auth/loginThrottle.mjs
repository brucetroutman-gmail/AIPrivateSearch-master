// Limit repeated failed logins. After MAX_FAILURES failed attempts for one email within WINDOW_MS,
// further attempts for that email are refused until the window has passed, even with the right
// password. A successful login clears the count. Kept in memory: a server restart clears it.

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

export function createLoginThrottle({ maxFailures = MAX_FAILURES, windowMs = WINDOW_MS, now = () => Date.now() } = {}) {
  const failures = new Map(); // key -> { count, firstAt }

  const keyFor = (email) => String(email || '').trim().toLowerCase();

  function current(key) {
    const entry = failures.get(key);
    if (!entry) return null;
    if (now() - entry.firstAt > windowMs) {
      failures.delete(key);
      return null;
    }
    return entry;
  }

  return {
    // null when the attempt may go ahead, otherwise the minutes until it may.
    blockedFor(email) {
      const entry = current(keyFor(email));
      if (!entry || entry.count < maxFailures) return null;
      return Math.max(1, Math.ceil((entry.firstAt + windowMs - now()) / 60000));
    },
    recordFailure(email) {
      const key = keyFor(email);
      const entry = current(key) || { count: 0, firstAt: now() };
      entry.count += 1;
      failures.set(key, entry);
    },
    recordSuccess(email) {
      failures.delete(keyFor(email));
    }
  };
}

export const loginThrottle = createLoginThrottle();
