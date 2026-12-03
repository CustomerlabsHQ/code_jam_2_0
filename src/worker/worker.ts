// The background worker. One tick frees the seats of expired holds, then runs
// every pending outbox job once.

import type { Context } from '../context.ts';
import { releaseExpiredHolds } from '../domain/holds.ts';
import { markAttemptFailed, markDone, pendingJobs } from '../outbox/outbox.ts';
import type { JobHandler } from './handlers.ts';

export interface TickResult {
  /** Jobs that finished on this tick. */
  processed: number;
  /** Jobs that threw on this tick. They are retried on a later tick until they run out of attempts. */
  failed: number;
}

export interface Worker {
  tick(): Promise<TickResult>;
  /** Resolves once no tick is running. */
  idle(): Promise<void>;
}

export function createWorker(ctx: Context, handlers: Record<string, JobHandler>): Worker {
  let queue: Promise<void> = Promise.resolve();

  async function runTick(): Promise<TickResult> {
    releaseExpiredHolds(ctx);

    const result: TickResult = { processed: 0, failed: 0 };
    for (const job of pendingJobs(ctx.db)) {
      try {
        const handler = handlers[job.type];
        if (!handler) throw new Error(`No handler for job type "${job.type}"`);
        await handler(job.payload);
        markDone(ctx.db, job, ctx.clock.now().toISOString());
        result.processed += 1;
      } catch (error) {
        markAttemptFailed(ctx.db, job, error, ctx.clock.now().toISOString());
        result.failed += 1;
      }
    }
    return result;
  }

  return {
    // Ticks never overlap: a tick asked for while another is running waits its turn.
    tick() {
      const next = queue.then(runTick);
      queue = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
    idle: () => queue,
  };
}
