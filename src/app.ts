// Puts the application together: database, providers, worker, HTTP routes.

import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Router } from './api/http.ts';
import { registerRoutes } from './api/routes.ts';
import { registerTestSupportRoutes } from './api/test-support.ts';
import { createClock } from './clock.ts';
import type { Clock } from './clock.ts';
import type { Context } from './context.ts';
import { openDatabase } from './db/database.ts';
import type { Database } from './db/database.ts';
import { FakeMailProvider } from './providers/fake-mail.ts';
import { FakePaymentProvider } from './providers/fake-payment.ts';
import { openProviderStore, providerStorePath } from './providers/store.ts';
import { createHandlers } from './worker/handlers.ts';
import { createWorker } from './worker/worker.ts';
import type { Worker } from './worker/worker.ts';

export interface AppOptions {
  /** Path of the SQLite file, or `:memory:`. */
  dbPath: string;
  /** Register the `/_` routes for checks. */
  testSupport?: boolean;
  /** Run the worker on a timer, this many milliseconds apart. Leave out to tick by hand. */
  workerIntervalMs?: number;
}

export interface App {
  ctx: Context;
  db: Database;
  clock: Clock;
  payment: FakePaymentProvider;
  mail: FakeMailProvider;
  worker: Worker;
  server: Server;
  /** Starts listening on 127.0.0.1. Port 0 picks a free port. */
  listen(port: number): Promise<{ port: number; baseUrl: string }>;
  close(): Promise<void>;
}

export function createApp(options: AppOptions): App {
  const db = openDatabase(options.dbPath);
  const providerStore = openProviderStore(providerStorePath(options.dbPath));
  const clock = createClock();
  const payment = new FakePaymentProvider(providerStore);
  const mail = new FakeMailProvider(providerStore);
  const ctx: Context = { db, clock, payment, mail };
  const worker = createWorker(ctx, createHandlers(ctx));

  const router = new Router();
  registerRoutes(router, ctx);
  if (options.testSupport) registerTestSupportRoutes(router, { clock, worker, payment, mail });

  const server = createServer((req, res) => {
    void router.handle(req, res);
  });
  let timer: NodeJS.Timeout | undefined;

  return {
    ctx,
    db,
    clock,
    payment,
    mail,
    worker,
    server,
    listen(port) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => {
          server.removeListener('error', reject);
          if (options.workerIntervalMs) {
            timer = setInterval(() => {
              worker.tick().catch((error) => console.error('worker tick failed', error));
            }, options.workerIntervalMs);
            timer.unref();
          }
          const address = server.address() as AddressInfo;
          resolve({ port: address.port, baseUrl: `http://127.0.0.1:${address.port}` });
        });
      });
    },
    async close() {
      if (timer) clearInterval(timer);
      if (server.listening) {
        await new Promise<void>((resolve) => {
          server.close(() => resolve());
          server.closeAllConnections();
        });
      }
      await worker.idle();
      db.close();
      providerStore.close();
    },
  };
}
