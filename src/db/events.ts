import type { Database, Row } from './database.ts';

/** An event as stored. `seatsAvailable` is worked out in the domain layer. */
export interface EventRecord {
  id: string;
  organiserId: string;
  name: string;
  startsAt: string;
  capacity: number;
  priceMinor: number;
  currency: string;
  createdAt: string;
}

function toEvent(row: Row): EventRecord {
  return {
    id: String(row.id),
    organiserId: String(row.organiser_id),
    name: String(row.name),
    startsAt: String(row.starts_at),
    capacity: Number(row.capacity),
    priceMinor: Number(row.price_minor),
    currency: String(row.currency),
    createdAt: String(row.created_at),
  };
}

/** Registers an organiser the first time we hear of them. Does nothing if they exist. */
export function ensureOrganiser(db: Database, id: string, name: string, createdAt: string): void {
  db.prepare('INSERT INTO organisers (id, name, created_at) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING').run(
    id,
    name,
    createdAt,
  );
}

export function insertEvent(db: Database, event: EventRecord): void {
  db.prepare(
    `INSERT INTO events (id, organiser_id, name, starts_at, capacity, price_minor, currency, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    event.id,
    event.organiserId,
    event.name,
    event.startsAt,
    event.capacity,
    event.priceMinor,
    event.currency,
    event.createdAt,
  );
}

export function findEvent(db: Database, id: string): EventRecord | undefined {
  const row = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  return row ? toEvent(row) : undefined;
}
