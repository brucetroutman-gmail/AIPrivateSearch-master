import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import loggerPkg from '../../../shared/utils/logger.mjs';
const { logger } = loggerPkg;

// The remote MySQL DB is a TESTING sink only (written/read by the two test-harness pages and
// their analysis tooling). In normal use it is not configured and not available, so the app
// must start and run fine without it: this module never throws at import, and the pool is
// created lazily on first use.
//
// The settings come ONLY from /Users/Shared/AIPrivateSearch/.env-aips-db, a file the owner hands
// to each tester machine (git-ignored, never shipped, never written by the app). DB_* lines in
// .env-aips or in the process environment are ignored. The file is read when the pool is first
// needed and again on each later call while it is missing, so a tester can add it without a
// restart.
//
// .env-aips is still loaded here for the other settings: ES imports are hoisted above
// server.mjs's own dotenv call and other modules read process.env at their top level, so moving
// this would silently break them.
dotenv.config({ path: '/Users/Shared/AIPrivateSearch/.env-aips', quiet: true });

export const DB_SETTINGS_FILE = '/Users/Shared/AIPrivateSearch/.env-aips-db';
const REQUIRED_DB_VARS = ['DB_HOST', 'DB_PORT', 'DB_USERNAME', 'DB_PASSWORD', 'DB_DATABASE'];

let pool = null;

// The five settings from .env-aips-db and the names that are missing or empty. A missing file
// gives all five as missing.
function readDbSettings() {
  const values = {};
  dotenv.config({ path: DB_SETTINGS_FILE, processEnv: values, quiet: true });
  return { values, missing: REQUIRED_DB_VARS.filter(v => !values[v]) };
}

// Whether the settings file is complete, for the Test menu check (never returns the values).
export function getDbSettingsStatus() {
  const { missing } = readDbSettings();
  return { configured: missing.length === 0, missing, file: DB_SETTINGS_FILE };
}

// The shared pool, created on first successful call. Returns null (never throws) when the DB is
// not configured, so callers must handle null, e.g. respond "Database not configured".
// No credential defaults are ever substituted: missing config means no pool.
export function getPool() {
  if (pool) return pool;

  const { values, missing } = readDbSettings();
  if (missing.length > 0) {
    logger.log(`Remote database not configured (${DB_SETTINGS_FILE} missing or lacks: ${missing.join(', ')}); database-backed test endpoints are disabled.`);
    return null;
  }

  pool = mysql.createPool({
    host: values.DB_HOST,
    port: values.DB_PORT,
    user: values.DB_USERNAME,
    password: values.DB_PASSWORD,
    database: values.DB_DATABASE,
    connectionLimit: 10,
    idleTimeout: 300000,
    typeCast: (field, next) => field.type === 'BLOB' || field.type === 'VAR_STRING' || field.type === 'STRING' || field.type === 'LONG_BLOB' || field.type === 'MEDIUM_BLOB' ? field.string() : next()
  });
  logger.log('Shared DB pool created');
  return pool;
}
