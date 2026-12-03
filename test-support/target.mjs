// Helper for checks that talk to Boxoffice over HTTP.
//
//   const target = await getTarget();
//   const { status, body } = await api(target.baseUrl, 'GET', '/api/events/evt_123');
//   await target.stop();
//
// If BOXOFFICE_URL is set, checks run against that server. Otherwise this
// repository's server is started on a free port with an empty in-memory
// database and the test-support routes switched on.

import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const START_TIMEOUT_MS = 15_000;

/**
 * @typedef {{ baseUrl: string, stop: () => Promise<void> }} Target
 * @typedef {{ body?: unknown, headers?: Record<string, string> }} ApiOptions
 * @typedef {{ status: number, body: any }} ApiResult
 */

/** @returns {Promise<Target>} */
export async function getTarget() {
  const fromEnv = process.env.BOXOFFICE_URL;
  if (fromEnv) {
    return { baseUrl: fromEnv.replace(/\/+$/, ''), stop: async () => {} };
  }
  return startLocalServer();
}

/**
 * @param {string} baseUrl
 * @param {string} method
 * @param {string} path
 * @param {ApiOptions} [options]
 * @returns {Promise<ApiResult>}
 */
export async function api(baseUrl, method, path, options = {}) {
  /** @type {Record<string, string>} */
  const headers = { ...(options.headers ?? {}) };
  /** @type {string | undefined} */
  let payload;
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(options.body);
  }
  const response = await fetch(baseUrl + path, { method, headers, body: payload });
  const text = await response.text();
  /** @type {any} */
  let body = text;
  if ((response.headers.get('content-type') ?? '').includes('application/json')) {
    body = text === '' ? null : JSON.parse(text);
  }
  return { status: response.status, body };
}

/** @returns {Promise<Target>} */
function startLocalServer() {
  const child = spawn(
    process.execPath,
    ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', join(ROOT, 'src', 'main.ts')],
    {
      cwd: ROOT,
      env: { ...process.env, PORT: '0', BOXOFFICE_DB: ':memory:', BOXOFFICE_TEST_SUPPORT: '1' },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  const killOnExit = () => child.kill();
  process.once('exit', killOnExit);

  const exited = new Promise((resolve) => child.once('exit', resolve));
  const stop = async () => {
    process.removeListener('exit', killOnExit);
    child.kill();
    await exited;
  };

  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => {
      void stop();
      reject(new Error(`Boxoffice did not start within ${START_TIMEOUT_MS} ms`));
    }, START_TIMEOUT_MS);

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const match = /listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(output);
      if (match) {
        clearTimeout(timer);
        resolve({ baseUrl: String(match[1]), stop });
      }
    });
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Boxoffice stopped before it was ready (exit code ${code})`));
    });
  });
}
