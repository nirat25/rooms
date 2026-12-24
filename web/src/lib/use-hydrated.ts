import { useSyncExternalStore } from "react";

/**
 * False until React runs in the browser. A form sent before that would be a plain page request,
 * so password forms use POST (a password never goes in the address) and their button waits for this.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
