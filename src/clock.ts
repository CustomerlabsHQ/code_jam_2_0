// The one place the application reads the time from.
// Everything that needs "now" takes a Clock, so time can be pinned in checks.

export interface Clock {
  now(): Date;
  /** Pin the clock to a fixed moment, or pass null to follow the system clock again. */
  set(now: Date | null): void;
}

export function createClock(): Clock {
  let pinned: number | null = null;
  return {
    now: () => new Date(pinned ?? Date.now()),
    set: (now) => {
      pinned = now === null ? null : now.getTime();
    },
  };
}
