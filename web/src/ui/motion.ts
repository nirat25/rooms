// Motion tokens as numbers, for code that animates in JavaScript. The CSS twins are the
// --spring-* / --dur-* / --ease variables in src/app/globals.css. Keep the two in step.

/** Spring used by springy (press, hover, open): stiffness and damping, mass 1. */
export const SPRING = { stiffness: 420, damping: 26 } as const;
/** Springs used by the toast and popover entrances in the design. */
export const SPRING_TOAST = { stiffness: 260, damping: 18 } as const;
export const SPRING_POPOVER = { stiffness: 250, damping: 17 } as const;

/** Largest squash or stretch, as a fraction of size (about 6 percent). */
export const MAX_DEFORM = 0.06;

/** Duration of the panel size morph between views, and of its reduced-motion cross-fade. */
export const PANEL_MORPH_MS = 420;
export const PANEL_FADE_MS = 160;

/** JavaScript timings of the controls; DUR_CLOSE_MS mirrors --dur-close. */
export const DUR_CLOSE_MS = 140;
export const SPINNER_AFTER_MS = 400;
export const COPIED_MS = 1600;

export const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Smoothstep between a and b. */
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Ease with about 2 percent overshoot, used for the panel morph. */
export const springEase = (x: number) => {
  const c1 = 0.75;
  const t = clamp01(x) - 1;
  return 1 + (c1 + 1) * t * t * t + c1 * t * t;
};
