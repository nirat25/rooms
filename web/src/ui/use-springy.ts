"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useReducedMotion } from "./motion-context";
import { springy } from "./springy";

export type UseSpringyOptions = { press?: boolean; hover?: boolean; open?: boolean };

/**
 * Press, hover and open squash and stretch on one element (at most about 6 percent, interruptible).
 * Attach the returned ref to the element. It composes with an inline base transform but not with one
 * that React changes over time. Under reduced motion nothing deforms.
 */
export function useSpringy<T extends HTMLElement = HTMLElement>(opts: UseSpringyOptions = {}): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  const { press = false, hover = false, open = false } = opts;
  useEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return springy(el, { press, hover, open, isReduced: () => reducedRef.current });
  }, [press, hover, open]);
  return ref;
}
