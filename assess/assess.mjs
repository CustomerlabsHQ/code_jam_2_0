// npm run assess
// Runs the final assessment against this project and prints the scorecard.
// The final round has to be unlocked first: npm run unlock -- <word>

import { runLocked } from './open.mjs';

await runLocked({
  bundle: 'final',
  mode: 'assess',
  locked: 'The final assessment is locked. Unlock the final round first: npm run unlock -- <word>',
});
