// Entry point for `npm start`.

import { createApp } from './app.ts';
import { WORKER_INTERVAL_MS, readConfig } from './config.ts';

const config = readConfig(process.env);

// With test support on, the worker only runs when a check asks for a tick,
// so checks see the same thing every time.
const app = createApp({
  dbPath: config.dbPath,
  testSupport: config.testSupport,
  workerIntervalMs: config.testSupport ? undefined : WORKER_INTERVAL_MS,
});

try {
  const { baseUrl } = await app.listen(config.port);
  console.log(`listening on ${baseUrl}`);
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code;
  console.error(
    code === 'EADDRINUSE'
      ? `Port ${config.port} is already in use. Stop the other server or set PORT to another number.`
      : error,
  );
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}
