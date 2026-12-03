import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA } from './schema.ts';

export type Database = DatabaseSync;

/** A row as SQLite hands it back. Repositories turn rows into typed objects. */
export type Row = Record<string, unknown>;

/** Opens a SQLite database at `path` (or `:memory:`), creating the folder if needed. */
export function openSqlite(path: string): Database {
  if (path !== ':memory:') mkdirSync(dirname(resolve(path)), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

/** Opens the application database and makes sure the tables exist. */
export function openDatabase(path: string): Database {
  const db = openSqlite(path);
  db.exec(SCHEMA);
  return db;
}

/**
 * Runs `work` in one transaction: every write is kept, or none is.
 * `work` must be synchronous. Never wait on a provider inside a transaction.
 */
export function transaction<T>(db: Database, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
