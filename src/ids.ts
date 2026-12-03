import { randomBytes } from 'node:crypto';

/** Short random identifier with a readable prefix, for example `bkg_9f2c61d04e7a13b5`. */
export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString('hex')}`;
}
