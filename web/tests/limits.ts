/** GitHub's machines take two to five times as long as a laptop, so every time limit is longer there. */
const SLOWER = process.env.CI ? 3 : 1;

/** A time limit in milliseconds, as measured on a laptop. */
export const limit = (ms: number): number => ms * SLOWER;
