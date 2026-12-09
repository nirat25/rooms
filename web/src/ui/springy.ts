// Plain-DOM spring: three scalar springs (press, hover, open kick) on a fixed step. One rAF loop
// runs only while something moves, then sleeps. Only `transform` on the element changes.
// Interruptible: a new press or hover while moving keeps the current position and velocity.
// Deformation never passes MAX_DEFORM (about 6 percent). Under reduced motion nothing deforms.
import { MAX_DEFORM, SPRING } from "./motion";

export type SpringyOptions = {
  press?: boolean;
  hover?: boolean;
  /** Spring on `[open]` or `.open` changes: opens a touch small and springs out. */
  open?: boolean;
  /** Return true to skip all deformation. Read on every event. */
  isReduced?: () => boolean;
};

type Axis = { x: number; v: number; t: number };
const axis = (): Axis => ({ x: 0, v: 0, t: 0 });
const STEP = 1 / 240;

export function springy(el: HTMLElement, opts: SpringyOptions = {}): () => void {
  const { press = false, hover = false, open = false } = opts;
  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => mql.matches || !!opts.isReduced?.();
  const p = axis();
  const h = axis();
  const o = axis();
  const base = el.style.transform;
  const baseOrigin = el.style.transformOrigin;
  const baseWill = el.style.willChange;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let pressing = false;
  let downAt = 0;
  let releaseTimer = 0;

  const step = (a: Axis) => {
    const f = -SPRING.stiffness * (a.x - a.t) - SPRING.damping * a.v;
    a.v += f * STEP;
    a.x += a.v * STEP;
  };
  const rest = (a: Axis) => Math.abs(a.x - a.t) < 0.0004 && Math.abs(a.v) < 0.01;
  const apply = () => {
    const squash = Math.max(-MAX_DEFORM, Math.min(MAX_DEFORM, p.x * 0.05 + o.x));
    // Squash is a little wider than it is shorter, so volume feels kept.
    const sy = 1 - squash;
    const sx = 1 + squash * 0.35;
    const lift = h.x * 2;
    el.style.transform = `${base} translate3d(0, ${(-lift).toFixed(3)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  };
  const settle = () => {
    p.x = p.t;
    p.v = 0;
    h.x = h.t;
    h.v = 0;
    o.x = o.t;
    o.v = 0;
  };
  const tick = (now: number) => {
    acc += Math.min(0.05, (now - last) / 1000);
    last = now;
    while (acc >= STEP) {
      step(p);
      step(h);
      step(o);
      acc -= STEP;
    }
    if (rest(p) && rest(h) && rest(o)) {
      settle();
      raf = 0;
      if (p.t || h.t || o.t) {
        apply();
      } else {
        el.style.transform = base;
        el.style.willChange = baseWill;
      }
      return;
    }
    apply();
    raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (raf) return;
    el.style.willChange = "transform";
    last = performance.now();
    acc = 0;
    raf = requestAnimationFrame(tick);
  };

  const onDown = (e: PointerEvent) => {
    if (reduced() || (e.target as Element).closest?.("input,textarea,select")) return;
    pressing = true;
    downAt = performance.now();
    clearTimeout(releaseTimer);
    p.t = 1;
    wake();
  };
  const release = () => {
    p.t = 0;
    wake();
  };
  // A quick tap still shows the squash: hold it for at least 90 ms before the spring lets go.
  const onUp = () => {
    if (!pressing) return;
    pressing = false;
    const wait = 90 - (performance.now() - downAt);
    if (wait > 0) releaseTimer = window.setTimeout(release, wait);
    else release();
  };
  const onEnter = (e: PointerEvent) => {
    if (reduced() || e.pointerType === "touch") return;
    h.t = 1;
    wake();
  };
  const onLeave = () => {
    h.t = 0;
    wake();
  };

  const opened = () => el.hasAttribute("open") || el.classList.contains("open");
  let wasOpen = opened();
  const observer = new MutationObserver(() => {
    const now = opened();
    if (now === wasOpen) return;
    wasOpen = now;
    if (reduced()) return;
    el.style.transformOrigin = "50% 0";
    // Opening starts a touch small and springs out; closing gives a small bump back.
    o.x = now ? -0.045 : 0.025;
    o.v = 0;
    wake();
  });

  if (press) {
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }
  if (hover) {
    el.addEventListener("pointerenter", onEnter);
    el.addEventListener("pointerleave", onLeave);
  }
  if (open) observer.observe(el, { attributes: true, attributeFilter: ["open", "class"] });
  const onMql = () => {
    if (!mql.matches) return;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    p.t = h.t = o.t = 0;
    settle();
    el.style.transform = base;
  };
  mql.addEventListener("change", onMql);

  return () => {
    if (raf) cancelAnimationFrame(raf);
    clearTimeout(releaseTimer);
    el.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    el.removeEventListener("pointerenter", onEnter);
    el.removeEventListener("pointerleave", onLeave);
    observer.disconnect();
    mql.removeEventListener("change", onMql);
    el.style.transform = base;
    el.style.transformOrigin = baseOrigin;
    el.style.willChange = baseWill;
  };
}
