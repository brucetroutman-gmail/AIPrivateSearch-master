// The remote test database settings follow the login:
//   - tester login (adm-prem-test@a.com): if .env-aips lacks the DB_* settings, copy them in from
//     /Users/Shared/AIPrivateSearch/.env-aips-db (a file the owner gives each tester machine;
//     it is git-ignored and never shipped);
//   - any other login: remove the DB_* settings from .env-aips, unless a tester session is still
//     active (so another user logging in cannot cut off a running tester).
// The running process is updated too (process.env and the cached pool), so no restart is needed.
//
// Safety: the settings are never removed unless .env-aips-db exists and is complete, so they
// can always be put back. Failures are logged and returned, never thrown: a login must not fail
// because of this file.

import dotenv from 'dotenv';
import { secureFs } from './secureFileOps.mjs';
import { resetDbPool } from '../db.mjs';
import { isTesterEmail } from '../auth/testerAccount.mjs';

const ENV_FILE = '/Users/Shared/AIPrivateSearch/.env-aips';
const VAULT_FILE = '/Users/Shared/AIPrivateSearch/.env-aips-db';
export const DB_KEYS = ['HOST', 'PORT', 'DATABASE', 'USERNAME', 'PASSWORD'].map(k => `DB_${k}`);
const DB_LINE = new RegExp(`^\\s*#?\\s*(${DB_KEYS.join('|')})\\s*=`);
const ACTIVE_DB_LINE = new RegExp(`^\\s*(${DB_KEYS.join('|')})\\s*=`);
const BLOCK_HEADER = '# Remote test database (added at tester login from .env-aips-db; removed at the next other login)';

const defaultIo = {
  read: (file) => secureFs.readFile(file, 'utf8'),
  write: (file, text) => secureFs.writeFile(file, text, { mode: 0o600 }),
  rename: (from, to) => secureFs.rename(from, to),
  envFile: ENV_FILE,
  vaultFile: VAULT_FILE
};

// File contents, or null when the file does not exist.
async function readOrNull(io, file) {
  try {
    return await io.read(file);
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

// The five values from .env-aips-db. Throws a plain-language error when any is missing.
function parseVault(text) {
  const values = dotenv.parse(text);
  const missing = DB_KEYS.filter(k => !values[k]);
  if (missing.length) throw new Error(`.env-aips-db is missing ${missing.join(', ')}`);
  return DB_KEYS.reduce((acc, k) => ({ ...acc, [k]: values[k] }), {});
}

// The file's lines without the DB_ settings (commented ones too) and this module's header.
const withoutDbLines = (text) => text.split('\n').filter(line => !DB_LINE.test(line) && line !== BLOCK_HEADER);

// Replace .env-aips through a new temp file so it is created with mode 600 (it holds credentials).
async function writeEnvFile(io, text) {
  const temp = `${io.envFile}.tmp`;
  await io.write(temp, text);
  await io.rename(temp, io.envFile);
}

function applyToProcess(values) {
  for (const k of DB_KEYS) {
    if (values) process.env[k] = values[k];
    else delete process.env[k];
  }
  resetDbPool();
}

export async function enableTestDb(io = defaultIo) {
  const vaultText = await readOrNull(io, io.vaultFile);
  if (vaultText === null) return { status: 'no-vault', note: `${io.vaultFile} not found; the tester DB stays unconfigured` };
  const values = parseVault(vaultText);

  const envText = (await readOrNull(io, io.envFile)) ?? '';
  const current = dotenv.parse(envText);
  const alreadyInFile = DB_KEYS.every(k => current[k] === values[k]);
  const alreadyInProcess = DB_KEYS.every(k => process.env[k] === values[k]);
  if (alreadyInFile && alreadyInProcess) return { status: 'already-enabled' };

  if (!alreadyInFile) {
    // Copy the vault's lines as written, so quoting and special characters survive.
    const vaultLines = vaultText.split('\n').filter(line => ACTIVE_DB_LINE.test(line));
    const kept = withoutDbLines(envText).join('\n').replace(/\n+$/, '');
    await writeEnvFile(io, `${kept ? kept + '\n\n' : ''}${BLOCK_HEADER}\n${vaultLines.join('\n')}\n`);
  }
  applyToProcess(values);
  return { status: 'enabled' };
}

export async function disableTestDb(io = defaultIo, { testerSessionActive = false } = {}) {
  if (testerSessionActive) return { status: 'kept-tester-session-active' };
  const envText = await readOrNull(io, io.envFile);
  const inFile = envText !== null && envText.split('\n').some(line => DB_LINE.test(line));
  const inProcess = DB_KEYS.some(k => process.env[k] !== undefined);
  if (!inFile && !inProcess) return { status: 'already-disabled' };

  // Never delete settings that cannot be restored.
  const vaultText = await readOrNull(io, io.vaultFile);
  if (vaultText === null) return { status: 'kept-no-vault', note: `${io.vaultFile} not found, so the DB settings were not removed` };
  parseVault(vaultText);

  if (inFile) {
    const kept = withoutDbLines(envText).join('\n').replace(/\n+$/, '');
    await writeEnvFile(io, kept ? kept + '\n' : '');
  }
  applyToProcess(null);
  return { status: 'disabled' };
}

// One change at a time: two logins at once must not interleave their file edits.
let queue = Promise.resolve();

// Called after a successful login. `hasActiveTesterSession` is only asked for on a non-tester login.
export function syncTestDbForLogin(user, hasActiveTesterSession, io = defaultIo) {
  const run = async () => {
    try {
      if (isTesterEmail(user && user.email)) return await enableTestDb(io);
      return await disableTestDb(io, { testerSessionActive: await hasActiveTesterSession() });
    } catch (error) {
      console.error(`[testDbConfig] ${error.message}`);
      return { status: 'error', error: error.message };
    }
  };
  const result = queue.then(run, run);
  queue = result.then(() => undefined, () => undefined);
  return result;
}
