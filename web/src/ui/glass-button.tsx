"use client";

import "./glass.css";
import { Button } from "@ui-sdk/react/button";
import { BackGlyph, FilterGlyph, ForwardGlyph, RoomsGlyph } from "./glyphs";
import { GlassLayer, GlassSwap } from "./liquid-glass/glass-layer";

export type GlassButtonVariant = "primary" | "secondary" | "quiet";
export type GlassButtonIcon = "back" | "forward" | "rooms" | "filter";

export type GlassButtonProps = {
  /** The label. Keep it a short string: the glass animates label changes. */
  children: string;
  variant?: GlassButtonVariant;
  size?: "md" | "sm";
  /** back, rooms and filter sit before the label; forward sits after it. */
  icon?: GlassButtonIcon;
  onClick?: () => void;
  /** Disabled buttons stay in the tab order off and read as waiting, not broken. */
  disabled?: boolean;
  type?: "button" | "submit";
  /** For a submit button inside a form: which answer this button sends. */
  name?: string;
  value?: string;
  /** A submit button that skips the form's field checks (for example Cancel). */
  formNoValidate?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-haspopup"?: "dialog" | "menu" | "listbox";
  "aria-expanded"?: boolean;
  "aria-controls"?: string;
};

const OPTICS = {
  primary: { light: 0, shadow: 0, rimShine: 0, refraction: 0.18, dispersion: 0 },
  quiet: { light: 0, shadow: 0, rimShine: 0, refraction: 0.14, dispersion: 0, borderColor: "#ffffff", borderAlpha: 0.7, borderWidth: 1 },
  secondary: { light: 0, shadow: 0, rimShine: 0, refraction: 0.18, dispersion: 0, borderColor: "#1b1915", borderAlpha: 0.24, borderWidth: 1.25 },
} as const;

const TONE = { primary: "lg-btn-ink", quiet: "lg-btn-quiet", secondary: "lg-btn-clear" } as const;

function Icon({ name }: { name: GlassButtonIcon }) {
  const cls = "lg-glyph";
  if (name === "back") return <BackGlyph className={cls} />;
  if (name === "forward") return <ForwardGlyph className={cls} />;
  if (name === "rooms") return <RoomsGlyph className={cls} />;
  return <FilterGlyph className={cls} />;
}

/**
 * A liquid-glass pill button. Without WebGL2 the CSS look stays (the same shape and colours);
 * under reduced motion the kit skips its pull and swell. Disabled uses aria-disabled, so it keeps
 * its place in reading order, and ignores clicks.
 */
export function GlassButton({
  children,
  variant = "secondary",
  size = "md",
  icon,
  onClick,
  disabled = false,
  type = "button",
  name,
  value,
  formNoValidate,
  className = "",
  ...aria
}: GlassButtonProps) {
  const cursor = disabled ? "cursor-default" : "cursor-pointer";
  return (
    <Button
      data-glass-host=""
      data-glass-tempo="quick"
      type={type}
      name={name}
      value={value}
      formNoValidate={formNoValidate}
      onClick={disabled ? undefined : onClick}
      aria-label={aria["aria-label"]}
      aria-haspopup={aria["aria-haspopup"]}
      aria-expanded={aria["aria-expanded"]}
      aria-controls={aria["aria-controls"]}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      className={`inline-flex shrink-0 ${cursor} items-center justify-center rounded-full font-semibold whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 ${TONE[variant]} ${
        size === "sm" ? "lg-btn-sm" : ""
      } ${disabled ? "lg-btn-off" : ""} ${className}`}
    >
      {/* The ink button is flat: the lens drew a soft pale rim on the dark fill. */}
      {variant === "primary" ? null : <GlassLayer material="tinted" pull={true} optics={OPTICS[variant]} />}
      {icon && icon !== "forward" ? <Icon name={icon} /> : null}
      <GlassSwap>{children}</GlassSwap>
      {icon === "forward" ? <Icon name="forward" /> : null}
    </Button>
  );
}

