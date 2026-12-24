import { describe, expect, it } from "vitest";
import { IDLE_AFTER_MS, MAX_DELAY_MS, MIN_DELAY_MS, MIN_GAP_MS, nextDelay, wakeDelay, type DelayInput } from "./refresh-schedule";

const quiet: DelayInput = { lastMs: MIN_DELAY_MS, changed: false, activity: false, hidden: false, quietMs: 0 };

/** Request times, over 30 minutes, of an open, untouched page whose room never changes. */
function untouchedRequests(): number[] {
  const times: number[] = [];
  let at = 0;
  let delay: number | null = MIN_DELAY_MS;
  while (delay !== null && at < 30 * 60_000) {
    at += delay;
    times.push(at);
    delay = nextDelay({ ...quiet, lastMs: delay, quietMs: at });
  }
  return times;
}

describe("nextDelay", () => {
  it("does not poll a hidden tab, whatever else happened", () => {
    expect(nextDelay({ ...quiet, hidden: true })).toBeNull();
    expect(nextDelay({ ...quiet, hidden: true, changed: true, activity: true })).toBeNull();
  });

  it("returns to the fastest step on a change or on activity", () => {
    expect(nextDelay({ ...quiet, lastMs: MAX_DELAY_MS, changed: true })).toBe(MIN_DELAY_MS);
    expect(nextDelay({ ...quiet, lastMs: MAX_DELAY_MS, activity: true })).toBe(MIN_DELAY_MS);
  });

  it("backs off while quiet and never leaves the bounds", () => {
    let delay = MIN_DELAY_MS;
    for (let i = 0; i < 30; i++) {
      const next = nextDelay({ ...quiet, lastMs: delay })!;
      expect(next).toBeGreaterThanOrEqual(delay);
      expect(next).toBeLessThanOrEqual(MAX_DELAY_MS);
      delay = next;
    }
    expect(delay).toBe(MAX_DELAY_MS);
    expect(nextDelay({ ...quiet, lastMs: 0 })).toBe(MIN_DELAY_MS);
  });

  it("keeps a visible page current at the slowest step once nobody has touched it for a long time", () => {
    expect(nextDelay({ ...quiet, quietMs: IDLE_AFTER_MS })).toBe(MAX_DELAY_MS);
    expect(nextDelay({ ...quiet, quietMs: IDLE_AFTER_MS, changed: true })).toBe(MAX_DELAY_MS);
    expect(nextDelay({ ...quiet, quietMs: IDLE_AFTER_MS, activity: true })).toBe(MIN_DELAY_MS);
  });

  it("checks at least every 15 s in the first minute after load", () => {
    const times = [0, ...untouchedRequests()];
    for (let i = 1; i < times.length && times[i - 1] < 60_000; i++) {
      expect(times[i] - times[i - 1]).toBeLessThanOrEqual(15_000);
    }
  });

  it("slows to one request per minute when left alone", () => {
    const times = untouchedRequests();
    expect(times.filter((t) => t <= 60_000).length).toBeLessThanOrEqual(7);
    expect(times.filter((t) => t > 180_000 && t <= 300_000).length).toBeLessThanOrEqual(2);
  });
});

describe("wakeDelay", () => {
  it("is immediate after a quiet spell and waits out the gap otherwise", () => {
    expect(wakeDelay(10_000, 0)).toBe(0);
    expect(wakeDelay(10_000, 10_000)).toBe(MIN_GAP_MS);
    expect(wakeDelay(10_500, 10_000)).toBe(MIN_GAP_MS - 500);
  });

  it("never waits longer than the gap when the clock steps back", () => {
    expect(wakeDelay(1_000, 60_000)).toBe(MIN_GAP_MS);
  });
});
