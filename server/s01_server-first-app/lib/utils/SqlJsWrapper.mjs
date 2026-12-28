 
 
import initSqlJs from 'sql.js';
import path from 'path';
import { secureFs } from './secureFileOps.mjs';

export class SqlJsWrapper {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.db = null;
    this.SQL = null;
    this.saveQueue = Promise.resolve();
  }

  async init() {
    this.SQL = await initSqlJs();
    
    // Create directory if it doesn't exist
    const dir = path.dirname(this.dbPath);
    try {
      await secureFs.mkdir(dir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
    
    // Load the existing database, or start a new one only when the file does not exist. Any
    // other failure (unreadable or empty file) is an error: silently starting an empty
    // database made searches report "no embeddings" and could overwrite the real file.
    let data;
    try {
      data = await secureFs.readFile(this.dbPath);
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        this.db = new this.SQL.Database();
        return;
      }
      throw new Error(`Cannot read the embeddings database ${this.dbPath}: ${error.message}`);
    }
    if (!data || data.length === 0) {
      throw new Error(`The embeddings database ${this.dbPath} is empty`);
    }
    try {
      const db = new this.SQL.Database(data);
      db.exec('SELECT COUNT(*) FROM sqlite_master'); // sql.js only notices a bad file on first use
      this.db = db;
    } catch (error) {
      throw new Error(`The embeddings database ${this.dbPath} is not a valid database: ${error.message}`);
    }
  }

  exec(sql) {
    if (!this.db) throw new Error('Database not initialized');
    this.db.exec(sql);
    this.save().catch(error => console.error(`[SqlJsWrapper] Saving ${this.dbPath} failed: ${error.message}`));
  }

  prepare(sql) {
    if (!this.db) throw new Error('Database not initialized');
    
    return {
      run: async (...params) => {
        const stmt = this.db.prepare(sql);
        stmt.bind(params);
        stmt.step();
        stmt.free();
        await this.save();
        return { changes: 1 };
      },
      get: (...params) => {
        const stmt = this.db.prepare(sql);
        stmt.bind(params);
        const result = stmt.step() ? stmt.getAsObject() : null;
        stmt.free();
        return result;
      },
      all: (...params) => {
        const results = [];
        const stmt = this.db.prepare(sql);
        stmt.bind(params);
        while (stmt.step()) {
          results.push(stmt.getAsObject());
        }
        stmt.free();
        return results;
      }
    };
  }

  // Saves run one after another, and each writes a temp file and renames it over the database,
  // so another reader never sees a half-written file.
  save() {
    if (!this.db) return Promise.resolve();
    const run = async () => {
      const data = this.db.export();
      const temp = `${this.dbPath}.tmp`;
      await secureFs.writeFile(temp, data);
      await secureFs.rename(temp, this.dbPath);
    };
    this.saveQueue = this.saveQueue.then(run, run);
    return this.saveQueue;
  }

  async close() {
    if (this.db) {
      await this.save();
      this.db.close();
    }
  }
}