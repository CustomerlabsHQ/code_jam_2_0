// npm run reset
// Puts the application source (src/ and test/) back to the last commit and
// removes files in those two folders that git does not know about.
// Everything else in the repository is left alone.
//
// npm run reset -- <commit>   restores src/ and test/ from that commit instead.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FOLDERS = ['src', 'test'];
const source = process.argv[2] ?? 'HEAD';

function git(args) {
  const result = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (result.error) {
    console.error(`Could not run git: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`git ${args.join(' ')} failed:`);
    console.error(result.stderr.trim());
    process.exit(1);
  }
  return result.stdout;
}

function lines(output) {
  return output.split('\n').filter((line) => line.trim() !== '');
}

const known = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${source}^{commit}`], { cwd: ROOT });
if (known.error || known.status !== 0) {
  console.error(`"${source}" is not a commit in this repository. Nothing was changed.`);
  process.exit(1);
}

const changed = lines(git(['diff', '--name-status', source, '--', ...FOLDERS]));
const untracked = lines(git(['ls-files', '--others', '--exclude-standard', '--', ...FOLDERS]));

console.log(`Reset src/ and test/ to ${source === 'HEAD' ? 'the last commit' : source}.`);
if (changed.length === 0 && untracked.length === 0) {
  console.log('Nothing to do: src/ and test/ already match.');
  process.exit(0);
}
if (changed.length > 0) {
  console.log('Will restore (M changed, D deleted, A added since):');
  for (const line of changed) console.log(`  ${line.replace(/\t/g, '  ')}`);
}
if (untracked.length > 0) {
  console.log('Will remove (not tracked by git):');
  for (const file of untracked) console.log(`  ${file}`);
}
console.log('Files outside src/ and test/ are left alone.');

git(['reset', '--quiet', source, '--', ...FOLDERS]);
git(['checkout', '--', ...FOLDERS]);
git(['clean', '--force', '-d', '--quiet', '--', ...FOLDERS]);

console.log('Done.');
