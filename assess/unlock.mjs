// npm run unlock -- <word>
// Unlocks the final round and writes its ticket into tickets/.

import { runLocked } from './open.mjs';

await runLocked({
  bundle: 'final',
  mode: 'unlock',
  locked: 'The final round is locked. Run: npm run unlock -- <word>',
});
