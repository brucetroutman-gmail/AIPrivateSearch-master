// Password hashing for local user accounts.
//
// New hashes use scrypt with a random 16-byte salt per password and are stored as
//   scrypt$N$r$p$<salt hex>$<hash hex>
// so the cost parameters travel with the hash and can be raised later without breaking
// existing accounts. Accounts created before this module stored an unsalted SHA-256 hex
// digest; verifyPassword() still accepts that form so nobody is locked out, and callers use
// needsRehash() to upgrade the stored value the next time the user logs in successfully.

import crypto from 'crypto';
import { promisify } from 'util';

const scrypt = promisify(crypto.scrypt);

const PARAMS = { N: 16384, r: 8, p: 1 };
const KEY_LENGTH = 64;
const SALT_BYTES = 16;
const PREFIX = 'scrypt';

// Upper bounds for parameters read back from storage, so a damaged or tampered record
// cannot make a login attempt allocate unbounded memory.
const MAX_N = 1 << 20;
const MAX_R = 16;
const MAX_P = 4;

const LEGACY_SHA256 = /^[0-9a-f]{64}$/;

export async function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length === 0) {
    throw new Error('Cannot hash an empty or non-string password');
  }
  const salt = crypto.randomBytes(SALT_BYTES);
  const derived = await scrypt(plain, salt, KEY_LENGTH, PARAMS);
  return [PREFIX, PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('hex'), derived.toString('hex')].join('$');
}

function equalHex(aHex, bHex) {
  const a = Buffer.from(aHex, 'hex');
  const b = Buffer.from(bHex, 'hex');
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

export async function verifyPassword(plain, stored) {
  if (typeof plain !== 'string' || typeof stored !== 'string') return false;

  if (stored.startsWith(`${PREFIX}$`)) {
    const [, nStr, rStr, pStr, saltHex, hashHex] = stored.split('$');
    const N = Number(nStr);
    const r = Number(rStr);
    const p = Number(pStr);
    const powerOfTwo = Number.isInteger(N) && N > 1 && (N & (N - 1)) === 0;
    if (!powerOfTwo || N > MAX_N || !Number.isInteger(r) || r < 1 || r > MAX_R
        || !Number.isInteger(p) || p < 1 || p > MAX_P || !saltHex || !hashHex) {
      return false;
    }
    const expected = Buffer.from(hashHex, 'hex');
    // scrypt output for a shorter length is a prefix of the longer one, so a truncated hash
    // would otherwise match. Require the full length.
    if (expected.length !== KEY_LENGTH) return false;
    const derived = await scrypt(plain, Buffer.from(saltHex, 'hex'), KEY_LENGTH, { N, r, p });
    return crypto.timingSafeEqual(derived, expected);
  }

  if (LEGACY_SHA256.test(stored)) {
    return equalHex(crypto.createHash('sha256').update(plain).digest('hex'), stored);
  }
  return false;
}

// True when the stored value is not in the current scrypt format (legacy SHA-256) or uses
// weaker parameters than the current ones.
export function needsRehash(stored) {
  if (typeof stored !== 'string' || !stored.startsWith(`${PREFIX}$`)) return true;
  const [, nStr, rStr, pStr] = stored.split('$');
  return Number(nStr) < PARAMS.N || Number(rStr) < PARAMS.r || Number(pStr) < PARAMS.p;
}
