"use client";

import "./glass.css";
import { GlassTabs, type GlassTabOption } from "./liquid-glass/glass-tabs";

export type SwitcherItem = {
  value: string;
  label: string;
  count: number;
  /** A "waiting on you" marker: a red dot, with the words for screen readers. */
  waitingOnYou?: boolean;
  /** Keep the words for screen readers but draw no dot. Used on the selected tab: the dot belongs where the person must act. */
  hideMarker?: boolean;
};

export type GlassSwitcherProps = {
  items: readonly SwitcherItem[];
  value: string;
  onChange: (value: string) => void;
  "aria-label"?: string;
  className?: string;
};

/**
 * The bottom view switcher: a glass segmented control whose selection slides as a lens.
 * One tab stop; arrow keys move the selection. Each tab shows its count. Without WebGL2 the
 * selection jumps and the CSS look stays.
 */
export function GlassSwitcher({ items, value, onChange, className = "", ...aria }: GlassSwitcherProps) {
  const options: GlassTabOption<string>[] = items.map((it) => ({
    value: it.value,
    "aria-label": `${it.label} (${it.count})${it.waitingOnYou ? ", waiting on you" : ""}`,
    label: (
      <span className="lg-tab-label">
        {it.waitingOnYou && !it.hideMarker ? <i className="rm-dot" aria-hidden="true" /> : null}
        <span>{it.label}</span>
        <span className="lg-tab-count">{it.count}</span>
      </span>
    ),
  }));
  return (
    <div className={`lg-switcher-host w-full ${className}`}>
      <GlassTabs
        aria-label={aria["aria-label"] ?? "Room views"}
        value={value}
        onValueChange={onChange}
        options={options}
        size="lg"
        highlightClassName="bg-ink"
      />
    </div>
  );
}
