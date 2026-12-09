"use client";

import "./glass.css";
import { useId, useRef, type Ref } from "react";
import { GlassButton } from "./glass-button";
import { CloseGlyph, SearchGlyph } from "./glyphs";

export type SearchToken = { id: string; label: string };

export type GlassSearchProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  "aria-label"?: string;
  /** Removable filter tokens shown inside the field, before the text. */
  tokens?: readonly SearchToken[];
  onRemoveToken?: (id: string) => void;
  /** A short result count shown at the end of the field, for example "12 results". */
  count?: string;
  onSubmit?: (value: string) => void;
  onClear?: () => void;
  /**
   * A trailing Filter trigger. The page owns the popover it opens: anchor a GlassPopover to
   * `filterAnchorRef`, which points at the trigger's wrapper.
   */
  filter?: {
    label?: string;
    expanded: boolean;
    onToggle: () => void;
    controls?: string;
  };
  /** Points at the Filter trigger's wrapper, so a popover can anchor to it. */
  filterAnchorRef?: Ref<HTMLSpanElement>;
  className?: string;
};

/**
 * A glass search pill that brightens on focus. Tokens are removable; Escape clears the text.
 * Controlled: the page owns `value`.
 */
export function GlassSearch({
  value,
  onChange,
  placeholder = "Search",
  tokens = [],
  onRemoveToken,
  count,
  onSubmit,
  onClear,
  filter,
  filterAnchorRef,
  className = "",
  ...aria
}: GlassSearchProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onChange("");
    onClear?.();
  };
  return (
    <form
      className={`lg-search ${className}`}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(value);
      }}
    >
      <SearchGlyph className="lg-search-icon" />
      {tokens.length ? (
        <span className="lg-tokens">
          {tokens.map((t) => (
            <span className="lg-tok" key={t.id}>
              <span>{t.label}</span>
              <button type="button" aria-label={`Remove filter: ${t.label}`} onClick={() => onRemoveToken?.(t.id)}>
                <CloseGlyph size={9} />
              </button>
            </span>
          ))}
        </span>
      ) : null}
      <input
        ref={input}
        id={id}
        type="search"
        className="lg-search-input"
        placeholder={placeholder}
        aria-label={aria["aria-label"] ?? placeholder}
        value={value}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            e.stopPropagation();
            clear();
          }
        }}
      />
      {count ? (
        <span className="lg-search-count" aria-live="polite">
          {count}
        </span>
      ) : null}
      {value ? (
        <button
          type="button"
          className="lg-search-clear"
          aria-label="Clear search"
          onClick={() => {
            clear();
            input.current?.focus();
          }}
        >
          <CloseGlyph />
        </button>
      ) : null}
      {filter ? (
        <span ref={filterAnchorRef} className="inline-flex shrink-0">
          <GlassButton
            variant="quiet"
            size="sm"
            icon="filter"
            className="lg-filter-btn"
            onClick={filter.onToggle}
            aria-haspopup="dialog"
            aria-expanded={filter.expanded}
            aria-controls={filter.controls}
          >
            {filter.label ?? "Filter"}
          </GlassButton>
        </span>
      ) : null}
    </form>
  );
}
