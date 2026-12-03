// The outbox: work that must happen after a change is saved, such as sending
// mail. A job is written in the same transaction as the change it belongs to,
// and the worker runs it afterwards. Delivery is at-least-once: a job that
// fails stays pending and is tried again on a later tick.

import type { Database, Row } from '../db/database.ts';
import { newId } from '../ids.ts';

export const MAX_ATTEMPTS = 5;

export type JobPayload = Record<string, unknown>;

export interface OutboxJob {
  id: string;
  type: string;
  payload: JobPayload;
  attempts: number;
}

function toJob(row: Row): OutboxJob {
  return {
    id: String(row.id),
    type: String(row.type),
    payload: JSON.parse(String(row.payload)) as JobPayload,
    attempts: Number(row.attempts),
  };
}

/** Adds a job. Call it inside the transaction that makes the change the job is about. */
export function enqueue(db: Database, type: string, payload: JobPayload, now: string): string {
  const id = newId('job');
  db.prepare('INSERT INTO outbox (id, type, payload, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    type,
    JSON.stringify(payload),
    now,
  );
  return id;
}

/** Jobs still waiting to be done, oldest first. */
export function pendingJobs(db: Database): OutboxJob[] {
  return db.prepare("SELECT * FROM outbox WHERE status = 'pending' ORDER BY created_at, rowid").all().map(toJob);
}

export function markDone(db: Database, job: OutboxJob, now: string): void {
  db.prepare("UPDATE outbox SET status = 'done', attempts = attempts + 1, processed_at = ? WHERE id = ?").run(
    now,
    job.id,
  );
}

/** Records a failed attempt. The job stays pending until it has used up MAX_ATTEMPTS. */
export function markAttemptFailed(db: Database, job: OutboxJob, error: unknown, now: string): void {
  const attempts = job.attempts + 1;
  const status = attempts >= MAX_ATTEMPTS ? 'failed' : 'pending';
  const message = error instanceof Error ? error.message : String(error);
  db.prepare('UPDATE outbox SET status = ?, attempts = ?, last_error = ?, processed_at = ? WHERE id = ?').run(
    status,
    attempts,
    message,
    now,
    job.id,
  );
}
