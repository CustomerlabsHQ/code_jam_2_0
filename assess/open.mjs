// Opens one of the locked bundles in this folder and runs what is inside it.
//
// A bundle is opened with a word that is announced during the workshop. Its
// contents are unpacked into a fresh folder under the system's temporary
// directory, run from there, and removed again afterwards. A word that worked
// is remembered in a file git ignores, so it only has to be typed once.
//
// Do not edit the files in this folder. The final assessment checks them.

import { createDecipheriv, scryptSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const REMEMBERED = join(HERE, '.unlocked');
const HEADER = 'BOXOFFICE-BUNDLE 1';

function remembered() {
  try {
    const words = JSON.parse(readFileSync(REMEMBERED, 'utf8'));
    return words !== null && typeof words === 'object' ? words : {};
  } catch {
    return {};
  }
}

function remember(name, word) {
  const words = remembered();
  if (words[name] === word) return;
  words[name] = word;
  try {
    writeFileSync(REMEMBERED, JSON.stringify(words, null, 2) + '\n');
  } catch {
    // Not being able to remember the word is not a reason to stop.
  }
}

/** Returns the files inside a bundle as { path: text }, or null when the word does not open it. */
function unlock(name, word) {
  try {
    const lines = readFileSync(join(HERE, `${name}.bundle`), 'utf8').split(/\r?\n/);
    if (lines[0] !== HEADER) return null;
    const data = Buffer.from(lines.slice(1).join(''), 'base64');
    const salt = data.subarray(0, 16);
    const iv = data.subarray(16, 28);
    const tag = data.subarray(28, 44);
    const key = scryptSync(word, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(`boxoffice:${name}`));
    decipher.setAuthTag(tag);
    const packed = Buffer.concat([decipher.update(data.subarray(44)), decipher.final()]);
    return JSON.parse(gunzipSync(packed).toString('utf8')).files;
  } catch {
    return null;
  }
}

function unpack(files) {
  const home = mkdtempSync(join(tmpdir(), 'boxoffice-'));
  for (const [path, text] of Object.entries(files)) {
    const parts = path.split('/');
    if (isAbsolute(path) || parts.includes('..')) continue;
    const target = join(home, ...parts);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return home;
}

function stop(message) {
  console.error(message);
  process.exitCode = 1;
}

/**
 * @param {{ bundle: string, mode: string, locked: string }} options
 *   bundle: which bundle to open. mode: what to ask it to do.
 *   locked: what to print when no word is known yet.
 */
export async function runLocked({ bundle, mode, locked }) {
  const typed = (process.argv[2] ?? '').trim().toLowerCase();
  const word = typed !== '' ? typed : remembered()[bundle];
  if (typeof word !== 'string' || word === '') return stop(locked);
  if (!existsSync(join(HERE, `${bundle}.bundle`))) {
    return stop(`assess/${bundle}.bundle is missing. Restore the assess folder from the workshop repository.`);
  }

  const files = unlock(bundle, word);
  if (files === null) {
    return stop(
      typed !== ''
        ? 'That word does not open it. Check the word and try again.'
        : 'The remembered word no longer opens it. Run the command again with the word.',
    );
  }
  remember(bundle, word);

  const home = unpack(files);
  const remove = () => {
    try {
      rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
      // Still in use. It is tried once more when the process ends.
    }
  };
  process.once('exit', remove);
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      remove();
      process.exit(130);
    });
  }

  let code = 1;
  try {
    const inside = await import(pathToFileURL(join(home, 'engine', 'entry.mjs')).href);
    code = await inside.run({ mode, root: ROOT, home });
  } catch (error) {
    console.error('The run stopped before it finished:');
    console.error(error instanceof Error ? error.message : error);
  } finally {
    remove();
  }
  // Let the output drain, then end. The timer only matters if something is still open.
  process.exitCode = code;
  setTimeout(() => process.exit(code), 3000).unref();
}
