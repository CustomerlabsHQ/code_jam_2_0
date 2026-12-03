export interface Config {
  port: number;
  dbPath: string;
  testSupport: boolean;
}

export const DEFAULT_PORT = 4310;
export const DEFAULT_DB_PATH = './data/boxoffice.db';

/** How often the background worker runs when the server is started normally. */
export const WORKER_INTERVAL_MS = 2000;

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const rawPort = env.PORT ?? String(DEFAULT_PORT);
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be a whole number from 0 to 65535, got "${rawPort}"`);
  }
  return {
    port,
    dbPath: env.BOXOFFICE_DB && env.BOXOFFICE_DB !== '' ? env.BOXOFFICE_DB : DEFAULT_DB_PATH,
    testSupport: env.BOXOFFICE_TEST_SUPPORT === '1',
  };
}
