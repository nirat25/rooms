"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(cb: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}

const OverrideContext = createContext<boolean | null>(null);

/**
 * Lets a page force reduced motion on (true) or off (false) for the Rooms components below it,
 * for example the design-system gallery's toggle. `null` follows the operating system setting.
 * The glass kit reads the operating system setting itself; this does not change the kit.
 */
export function MotionProvider({ reduced, children }: { reduced: boolean | null; children: ReactNode }) {
  return <OverrideContext.Provider value={reduced}>{children}</OverrideContext.Provider>;
}

/** True when motion should be reduced: no deformation, fades only. */
export function useReducedMotion(): boolean {
  const override = useContext(OverrideContext);
  const system = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
  return override ?? system;
}
