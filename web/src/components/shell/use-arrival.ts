"use client";

import { useCallback, useEffect, useRef } from "react";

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
      const there = new URL(window.location.href).searchParams.get("view") === view;
      const el = there
        ? [...document.querySelectorAll<HTMLElement>(`[data-item-ref="${ref}"]`)].find((e) => e.getClientRects().length > 0)
        : undefined;
      if (!el) {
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
