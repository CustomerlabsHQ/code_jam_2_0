// Where the fake providers keep their own records. They stand in for outside
// services, so their data lives in a separate database from the application's.

import { basename, dirname, extname, join } from 'node:path';
import { openSqlite } from '../db/database.ts';
import type { Database } from '../db/database.ts';

const PROVIDER_SCHEMA = `
CREATE TABLE IF NOT EXISTS charges (
  id               TEXT PRIMARY KEY,
  amount_minor     INTEGER NOT NULL,
  currency         TEXT NOT NULL,
  reference        TEXT NOT NULL,
  idempotency_key  TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS refunds (
  id               TEXT PRIMARY KEY,
  charge_id        TEXT NOT NULL,
  amount_minor     INTEGER NOT NULL,
  idempotency_key  TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS sent_mail (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient   TEXT NOT NULL,
  template    TEXT NOT NULL,
  booking_id  TEXT NOT NULL
);
`;

/** `data/boxoffice.db` keeps provider records in `data/boxoffice.providers.db`. */
export function providerStorePath(dbPath: string): string {
  if (dbPath === ':memory:') return ':memory:';
  const extension = extname(dbPath);
  return join(dirname(dbPath), `${basename(dbPath, extension)}.providers${extension}`);
}

export function openProviderStore(path: string): Database {
  const store = openSqlite(path);
  store.exec(PROVIDER_SCHEMA);
  return store;
}
