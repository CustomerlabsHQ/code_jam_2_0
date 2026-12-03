// npm run doctor
// Checks that this machine can run Boxoffice. Prints one line per check and
// ends with READY or NOT READY.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIN_NODE = [22, 13];

// Keep the output to one line per check: Node's "experimental feature" notes are not problems.
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
  const type = typeof rest[0] === 'string' ? rest[0] : rest[0]?.type;
  if (type !== 'ExperimentalWarning') emitWarning.call(process, warning, ...rest);
};

const checks = [
  ['Node.js version', checkNode],
  ['node:sqlite', checkSqlite],
  ['git', checkGit],
  ['dependencies', checkInstall],
  ['server', checkServer],
];

let failures = 0;
for (const [name, run] of checks) {
  try {
    console.log(`ok    ${name}: ${await run()}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL  ${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
console.log(failures === 0 ? 'READY' : 'NOT READY');
process.exit(failures === 0 ? 0 : 1);

function checkNode() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  const [minMajor, minMinor] = MIN_NODE;
  if (major < minMajor || (major === minMajor && minor < minMinor)) {
    throw new Error(`found ${process.version}, need ${MIN_NODE.join('.')} or newer. Install a newer Node.js.`);
  }
  return `${process.version} (${MIN_NODE.join('.')} or newer is needed)`;
}

async function checkSqlite() {
  let sqlite;
  try {
    sqlite = await import('node:sqlite');
  } catch {
    throw new Error('this Node.js has no built-in SQLite. Install Node.js 22.13 or newer.');
  }
  const db = new sqlite.DatabaseSync(':memory:');
  const row = db.prepare('SELECT sqlite_version() AS version').get();
  db.close();
  return `built in, SQLite ${row.version}`;
}

function checkGit() {
  const version = spawnSync('git', ['--version'], { encoding: 'utf8' });
  if (version.error || version.status !== 0) {
    throw new Error('git was not found. Install git and open a new terminal.');
  }
  const inside = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: ROOT, encoding: 'utf8' });
  if (inside.status !== 0) {
    throw new Error('this folder is not a git repository. Get the project with `git clone`, not as a zip file.');
  }
  return `${version.stdout.trim()}, and this folder is a git repository`;
}

function checkInstall() {
  const missing = ['typescript', join('@types', 'node')].filter(
    (name) => !existsSync(join(ROOT, 'node_modules', name, 'package.json')),
  );
  if (missing.length > 0) {
    throw new Error('packages are not installed. Run `npm install` in this folder.');
  }
  return 'typescript and @types/node are installed';
}

async function checkServer() {
  delete process.env.BOXOFFICE_URL;
  const { getTarget, api } = await import('../test-support/target.mjs');
  const target = await getTarget();
  try {
    const created = await api(target.baseUrl, 'POST', '/api/organisers/org_doctor/events', {
      headers: { 'X-Organiser-Id': 'org_doctor' },
      body: { name: 'Doctor check', startsAt: '2030-01-01T18:00:00.000Z', capacity: 3, priceMinor: 1000, currency: 'INR' },
    });
    if (created.status !== 201) {
      throw new Error(`started, but creating an event answered ${created.status}`);
    }
    const read = await api(target.baseUrl, 'GET', `/api/events/${created.body.event.id}`);
    if (read.status !== 200 || read.body.event.seatsAvailable !== 3) {
      throw new Error(`started, but reading an event answered ${read.status}`);
    }
    return `starts and answers on ${target.baseUrl}`;
  } finally {
    await target.stop();
  }
}
