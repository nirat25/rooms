/**
 * Timing of the room page's live refresh. Pure: the component owns timers and listeners.
 * Activity is read only in the browser, to time polling; it is never sent anywhere.
 */

/** Fastest polling step. */
export const MIN_DELAY_MS = 5_000;
/** Slowest polling step. */
export const MAX_DELAY_MS = 60_000;
/** After this long without user activity a visible page polls at the slowest step. It never stops:
 * a room left open on a second screen must stay current. */
export const IDLE_AFTER_MS = 300_000;
/** No two requests from one tab start closer together than this. */
export const MIN_GAP_MS = 2_000;

/** Below this the delay grows gently, so a freshly loaded page stays live for its first minute. */
const WARM_BELOW_MS = 15_000;
const WARM_GROWTH = 1.2;
const COLD_GROWTH = 2;

export interface DelayInput {
  /** The delay that led to the check just made. */
  lastMs: number;
  /** The check found a new revision. */
  changed: boolean;
  /** The person did something since the previous check. */
  activity: boolean;
  /** The tab is hidden. */
  hidden: boolean;
  /** Time since the person last did something. */
  quietMs: number;
}

/** Delay before the next check, or null for no check until something wakes the page. */
export function nextDelay({ lastMs, changed, activity, hidden, quietMs }: DelayInput): number | null {
  if (hidden) return null;
  if (activity) return MIN_DELAY_MS;
  if (quietMs >= IDLE_AFTER_MS) return MAX_DELAY_MS;
  if (changed) return MIN_DELAY_MS;
  const grown = Math.round(lastMs * (lastMs < WARM_BELOW_MS ? WARM_GROWTH : COLD_GROWTH));
  return Math.min(MAX_DELAY_MS, Math.max(MIN_DELAY_MS, grown));
}

/** How long an immediate check must wait so requests stay `MIN_GAP_MS` apart. */
export function wakeDelay(nowMs: number, lastCheckMs: number): number {
  return Math.min(MIN_GAP_MS, Math.max(0, lastCheckMs + MIN_GAP_MS - nowMs));
}
