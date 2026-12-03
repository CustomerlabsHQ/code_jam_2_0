// npm run practice -- <word>
// Runs the practice check against this project. After the first time the word
// is remembered, and `npm run practice` is enough.

import { runLocked } from './open.mjs';

await runLocked({
  bundle: 'practice',
  mode: 'practice',
  locked: 'The practice check is locked. The first time, run: npm run practice -- <word>',
});
