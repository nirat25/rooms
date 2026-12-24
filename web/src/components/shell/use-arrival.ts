"use client";

import { useCallback, useEffect, useRef } from "react";

/** Sent while the asked-for item is not on screen, so a view that has it folded away can open up. */
export const ARRIVE_EVENT = "rooms:arrive";

/**
 * Opens an item the person asked for: once its view is on screen, the element with
 * data-item-ref scrolls into view and lights one time. Works across client-side view changes.
 */
export function useArrival() {
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return useCallback((ref: string, view: string) => {
    cancelAnimationFrame(frame.current);
    const until = performance.now() + 5000;
    const look = () => {
      // Wait for the URL to show the view, so a copy of the item in the view being left is not lit.
      const url = new URL(window.location.href).searchParams;
      // A decision link names its decision: wait for it, or the row on the screen being left would take the light.
      const there = url.get("view") === view && (view !== "decisions" || url.get("d") === ref);
      const el = there
        ? [...document.querySelectorAll<HTMLElement>(`[data-item-ref="${ref}"]`)].find((e) => e.getClientRects().length > 0)
        : undefined;
      if (!el) {
        if (there) window.dispatchEvent(new CustomEvent(ARRIVE_EVENT, { detail: ref }));
        if (performance.now() < until) frame.current = requestAnimationFrame(look);
        return;
      }
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
      el.removeAttribute("data-arrived");
      void el.offsetWidth; // restart the light if the same item is opened again
      el.setAttribute("data-arrived", "true");
      window.setTimeout(() => el.removeAttribute("data-arrived"), 1600);
    };
    frame.current = requestAnimationFrame(look);
  }, []);
}
