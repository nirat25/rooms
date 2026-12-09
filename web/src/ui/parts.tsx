import type { ReactNode } from "react";
import "./parts.css";

/* ---------- Disc: two initials on a person colour ---------- */

/** A stable colour step (1 to 12) for a person, from any stable id such as their name or id. */
export function personTone(id: string): number {
  let h = 7;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (h % 12) + 1;
}

/** Two initials from a display name: "Maya Okafor" gives "MO"; "Dev" gives "DE". */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export type DiscProps = {
  /** Two letters. Pass `name` instead to derive them. */
  initials?: string;
  name?: string;
  /** Colour step 1 to 12. Default: stable from `id`, else from the name. */
  tone?: number;
  id?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

/**
 * A person disc. The label is the initials; give `name` so screen readers hear the person, not
 * two letters. A disc never shows presence or activity.
 */
export function Disc({ initials, name, tone, id, size = "md", className = "" }: DiscProps) {
  const text = (initials ?? (name ? initialsOf(name) : "?")).slice(0, 2);
  const step = tone ?? personTone(id ?? name ?? text);
  return (
    <span
      className={`rm-disc ${className}`}
      data-size={size}
      style={{ ["--disc-bg" as string]: `var(--disc-${((step - 1) % 12) + 1})` }}
      role={name ? "img" : undefined}
      aria-label={name}
      aria-hidden={name ? undefined : true}
    >
      {text}
    </span>
  );
}

export type DiscPerson = { id: string; name: string; initials?: string; tone?: number };

export type DiscStackProps = {
  people: readonly DiscPerson[];
  /** Most discs shown before "+N". Never more than 3. */
  max?: number;
  size?: "sm" | "md" | "lg";
  /** Show "12 people" after the discs. */
  showCount?: boolean;
  /** Background the discs' separating ring should match (default the sheet). */
  ring?: string;
  className?: string;
};

/** At most three discs, then "+N", with the full count in words. Discs never overlap, so no initial is clipped. */
export function DiscStack({ people, max = 3, size = "md", showCount = false, ring, className = "" }: DiscStackProps) {
  const cap = Math.min(3, Math.max(1, max));
  const shown = people.slice(0, cap);
  const rest = people.length - shown.length;
  return (
    <span className={`rm-discs ${className}`} style={ring ? { ["--ring" as string]: ring } : undefined}>
      {shown.map((p) => (
        <Disc key={p.id} id={p.id} name={p.name} initials={p.initials} tone={p.tone} size={size} />
      ))}
      {rest > 0 ? (
        <span className="rm-disc-more" aria-hidden="true">
          +{rest}
        </span>
      ) : null}
      {showCount ? <span className="rm-discs-words">{people.length} people</span> : null}
      <span className="sr-only">{people.map((p) => p.name).join(", ")}</span>
    </span>
  );
}

/* ---------- StatusMark: "Waiting on you" is a red marker plus words, never colour alone ---------- */

export type StatusMarkProps = {
  /** "waiting" (default) shows the red marker and "Waiting on you". "quiet" shows plain muted words. */
  kind?: "waiting" | "quiet" | "words";
  /** Override the words. The marker still follows `kind`. */
  children?: ReactNode;
  /** Larger red heading style, for a band's first line. */
  large?: boolean;
  className?: string;
};

export function StatusMark({ kind = "waiting", children, large = false, className = "" }: StatusMarkProps) {
  if (kind === "words") {
    // The same message without a dot, for screens that already show one red dot where the person must act.
    return (
      <span className={`rm-status rm-status-words ${className}`}>{children ?? "Waiting on you"}</span>
    );
  }
  if (kind === "quiet") {
    return (
      <span className={`rm-status ${className}`} data-tone="quiet">
        {children}
      </span>
    );
  }
  return (
    <span className={`rm-status ${large ? "rm-status-lg" : ""} ${className}`}>
      <i className="rm-dot" aria-hidden="true" />
      {children ?? "Waiting on you"}
    </span>
  );
}

/* ---------- DecisionGlyph: the diamond that marks a decision wherever it appears ---------- */

export function DecisionGlyph({ className = "", title }: { className?: string; title?: string }) {
  return (
    <span className={`rm-diamond ${className}`} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      ◇
    </span>
  );
}
