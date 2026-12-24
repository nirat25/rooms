/**
 * Moves the keyboard on after an action, unless the person has already gone to a field: a late move would send
 * what they type into the wrong place. `from` is where the focus was when the action began.
 */
export function followFocus(to: HTMLElement | null | undefined, from: Element | null = null, options?: FocusOptions) {
  const now = document.activeElement;
  if (now && now !== from && now.matches("input, textarea, select, [contenteditable=true]")) return;
  to?.focus(options);
}
