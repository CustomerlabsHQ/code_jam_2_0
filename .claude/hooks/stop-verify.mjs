// Claude Code Stop hook: the agent cannot finish while `npm run verify` is red.
//
// Claude Code runs this when the agent is about to end its turn and sends the
// event as JSON on stdin. Printing {"decision": "block", "reason": "..."} and
// exiting 0 sends the agent back to work with the reason in front of it.
// Printing nothing, or a systemMessage, lets it stop.
//
// Three guards keep this from trapping a session:
//   1. Nothing to judge, no block. If the working tree has no changes, the
//      hook stays out of the way (a question about the code is not a change).
//   2. A limit. After `stopHook.maxBlocks` blocks in a row (verify.config.json,
//      default 3) the agent is allowed to stop and the human is told verify is
//      still red. Claude Code has its own cap as well.
//   3. Never block on the hook's own failure. If verify cannot be started,
//      times out, or ends without a verdict, the agent may stop and the human
//      is warned. Only a real NOT DONE blocks.
//
// What it expects from `npm run verify`: exit code 0 when every promise holds,
// and a line that says exactly NOT DONE, with a non-zero exit code, when one
// is broken. While verify is still the empty stub, the hook only says so.

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STATE_FILE = join(ROOT, '.boxoffice', 'stop-gate.json');
const REASON_LIMIT = 6000;

function allow(message) {
  if (message) console.log(JSON.stringify({ systemMessage: message }));
  process.exit(0);
}

function block(reason) {
  console.log(JSON.stringify({ decision: 'block', reason }));
  process.exit(0);
}

function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function main() {
  const event = readJson(0, {});
  const config = readJson(join(ROOT, 'verify.config.json'), {}).stopHook ?? {};
  const maxBlocks = Number.isInteger(config.maxBlocks) ? config.maxBlocks : 3;
  const timeoutMs = (Number.isInteger(config.verifyTimeoutSeconds) ? config.verifyTimeoutSeconds : 120) * 1000;
  const session = String(event.session_id ?? 'unknown');

  const status = spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' });
  if (status.error || status.status !== 0) {
    allow('Stop gate: could not read git status, so verify was not run. Not blocking.');
  }
  if (status.stdout.trim() === '') allow();

  const verify = spawnSync(process.execPath, [join(ROOT, 'scripts', 'verify.mjs')], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
  });
  const output = `${verify.stdout ?? ''}${verify.stderr ?? ''}`.trim();
  const state = readJson(STATE_FILE, {});
  const save = (blocks) => {
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    writeFileSync(STATE_FILE, `${JSON.stringify({ [session]: { blocks } }, null, 2)}\n`);
  };

  if (verify.error || verify.signal) {
    allow(`Stop gate: verify did not finish (${verify.error?.message ?? verify.signal}). Not blocking. Run npm run verify yourself.`);
  }
  if (verify.status === 0) {
    save(0);
    allow('Stop gate: npm run verify says DONE.');
  }
  if (/verify is not written yet/.test(output)) {
    allow('Stop gate: npm run verify is not written yet, so nothing checked this change.');
  }
  if (!/^NOT DONE$/m.test(output)) {
    allow(`Stop gate: verify exited ${verify.status} without a verdict. Not blocking. Run npm run verify yourself.`);
  }

  // A real NOT DONE. Count the blocks in this run of work: a stop that does
  // not follow one of our own blocks starts the count again.
  const earlier = event.stop_hook_active === true ? Number(state[session]?.blocks ?? 0) : 0;
  if (earlier >= maxBlocks) {
    allow(`Stop gate: verify is still NOT DONE after ${maxBlocks} blocks. The agent may stop, and the work is not finished. Run npm run verify.`);
  }
  const blocks = earlier + 1;
  save(blocks);

  const detail = output.length > REASON_LIMIT ? `...\n${output.slice(-REASON_LIMIT)}` : output;
  const last =
    blocks === maxBlocks
      ? '\nThis is the last time you will be sent back. If you cannot make verify pass now, stop patching. Give the human an options brief: what you tried, what still fails, the options, and the one you recommend.'
      : '';
  block(
    `npm run verify says NOT DONE, so this is not finished (block ${blocks} of ${maxBlocks}).\n\n${detail}\n\n` +
      'Fix the cause in the application code and run npm run verify again. ' +
      `Do not edit the verify script, verify.config.json, the hooks or assess/ to get a pass.${last}`,
  );
}

try {
  main();
} catch (error) {
  allow(`Stop gate: the hook itself failed (${error instanceof Error ? error.message : String(error)}). Not blocking.`);
}
