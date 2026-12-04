// Claude Code PreToolUse hook for the file-editing tools.
//
// Refuses an edit to a protected path. The agent being judged does not get to
// change the judge. The list is `protected` in verify.config.json. An entry
// that ends with "/" is a whole folder.
//
// It ships protecting assess/ only. When your own check, spec or hooks are
// ready, add them to the list so the agent cannot edit them to get a pass.
//
// Claude Code sends the tool call as JSON on stdin. Answering with
// permissionDecision "deny" stops the call and shows the reason to the agent.
// This hook covers the Edit and Write tools. A change made some other way,
// for example by a shell command, is not stopped here.

import { readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_PROTECTED = ['assess/'];

function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

/** The real location of a path, following links, even when the file itself does not exist yet. */
function real(path) {
  let current = resolve(path);
  const tail = [];
  for (;;) {
    try {
      return join(realpathSync(current), ...tail);
    } catch {
      const parent = dirname(current);
      if (parent === current) return resolve(path);
      tail.unshift(current.slice(parent.length).replace(/^[\\/]/, ''));
      current = parent;
    }
  }
}

const event = readJson(0, {});
const input = event.tool_input ?? {};
const target = input.file_path ?? input.notebook_path;
if (typeof target !== 'string' || target === '') process.exit(0);

const listed = readJson(join(ROOT, 'verify.config.json'), {}).protected;
const protectedPaths = Array.isArray(listed) && listed.length > 0 ? listed : DEFAULT_PROTECTED;

// Claude Code sends absolute paths, with backslashes on Windows. Compare with forward slashes.
const absolute = isAbsolute(target) ? target : resolve(String(event.cwd ?? ROOT), target);
const inRepo = relative(real(ROOT), real(absolute)).split('\\').join('/');
const lower = inRepo.toLowerCase();

const hit = protectedPaths.find((entry) => {
  const rule = String(entry).toLowerCase();
  return rule.endsWith('/') ? lower.startsWith(rule) || lower === rule.slice(0, -1) : lower === rule;
});
if (!hit) process.exit(0);

console.log(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason:
        `${inRepo} is part of the harness (protected: ${hit}) and is not yours to edit. ` +
        'If a check looks wrong, stop and tell the human why. Do not change it to get a pass.',
    },
  }),
);
