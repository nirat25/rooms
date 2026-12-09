"use client";

import "./glass.css";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { ChevronGlyph } from "./glyphs";
import { GlassCard } from "./liquid-glass/glass-card";
import { useSpringy } from "./use-springy";

export type Placement = "bottom" | "top" | "right" | "left";

export type PopoverPosition = {
  placement: Placement;
  left: number;
  top: number;
  /** Where the pointer sits along the edge nearest the trigger, in px from the popover's top-left. */
  pointer: number;
};

const MARGIN = 12; // keep this far from the viewport edge
const GAP = 12; // space between trigger and popover (room for the pointer)
const POINTER_PAD = 22; // keep the pointer this far from a corner

const ORDER: Record<Placement, Placement[]> = {
  bottom: ["bottom", "top", "right", "left"],
  top: ["top", "bottom", "right", "left"],
  right: ["right", "left", "bottom", "top"],
  left: ["left", "right", "bottom", "top"],
};

/**
 * Pure placement. Tries the preferred side first, then the others in turn, and takes the first
 * where the whole popover fits inside the viewport. If none fits, it takes the side with the most
 * room and clamps the popover inside the viewport. The pointer always aims at the trigger's centre.
 */
export function computePosition(
  anchor: { left: number; top: number; width: number; height: number },
  pop: { width: number; height: number },
  viewport: { width: number; height: number },
  preferred: Placement = "bottom",
): PopoverPosition {
  const space = {
    bottom: viewport.height - (anchor.top + anchor.height) - GAP - MARGIN,
    top: anchor.top - GAP - MARGIN,
    right: viewport.width - (anchor.left + anchor.width) - GAP - MARGIN,
    left: anchor.left - GAP - MARGIN,
  };
  const fits = (p: Placement) =>
    p === "bottom" || p === "top" ? space[p] >= pop.height : space[p] >= pop.width;
  const order = ORDER[preferred];
  let placement = order.find(fits);
  if (!placement) placement = order.slice().sort((a, b) => space[b] - space[a])[0];

  const cx = anchor.left + anchor.width / 2;
  const cy = anchor.top + anchor.height / 2;
  let left: number;
  let top: number;
  if (placement === "bottom" || placement === "top") {
    left = cx - pop.width / 2;
    top = placement === "bottom" ? anchor.top + anchor.height + GAP : anchor.top - GAP - pop.height;
  } else {
    top = cy - pop.height / 2;
    left = placement === "right" ? anchor.left + anchor.width + GAP : anchor.left - GAP - pop.width;
  }
  left = Math.max(MARGIN, Math.min(left, viewport.width - MARGIN - pop.width));
  top = Math.max(MARGIN, Math.min(top, viewport.height - MARGIN - pop.height));
  const along = placement === "bottom" || placement === "top" ? cx - left : cy - top;
  const length = placement === "bottom" || placement === "top" ? pop.width : pop.height;
  const pointer = Math.max(POINTER_PAD, Math.min(along, length - POINTER_PAD));
  return { placement, left, top, pointer };
}

export type GlassPopoverProps = {
  open: boolean;
  onClose: () => void;
  /** The trigger. The popover points at it and stays beside it. */
  anchorRef: RefObject<HTMLElement | null>;
  /** Preferred side. It flips to another side when this one would leave the viewport. */
  placement?: Placement;
  /** Accessible name of the dialog. */
  label: string;
  /** Width in px (default 300). Never wider than the viewport minus margins. */
  width?: number;
  children: ReactNode;
  id?: string;
};

/**
 * A glass popover anchored to its trigger, with a small pointer on the edge nearest the trigger.
 * It renders into document.body, closes on Escape and on a press outside, and returns focus to
 * the trigger on Escape. Content sits on a nearly solid tint, never directly on busy backdrop.
 */
export function GlassPopover({ open, onClose, anchorRef, placement = "bottom", label, width = 300, children, id }: GlassPopoverProps) {
  if (!open) return null;
  return (
    <PopoverSurface onClose={onClose} anchorRef={anchorRef} placement={placement} label={label} width={width} id={id}>
      {children}
    </PopoverSurface>
  );
}

function PopoverSurface({
  onClose,
  anchorRef,
  placement,
  label,
  width,
  children,
  id,
}: Omit<GlassPopoverProps, "open">) {
  const shell = useSpringy<HTMLDivElement>({ open: true });
  const [pos, setPos] = useState<PopoverPosition | null>(null);

  const measure = useCallback(() => {
    const el = shell.current;
    const anchor = anchorRef.current;
    if (!el || !anchor) return;
    const a = anchor.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const next = computePosition(
      { left: a.left, top: a.top, width: a.width, height: a.height },
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: vw, height: vh },
      placement,
    );
    setPos((prev) =>
      prev && prev.placement === next.placement && Math.abs(prev.left - next.left) < 0.5 && Math.abs(prev.top - next.top) < 0.5 && Math.abs(prev.pointer - next.pointer) < 0.5
        ? prev
        : next,
    );
  }, [anchorRef, placement, shell]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    // Start the open spring after the first measured paint.
    const el = shell.current;
    const raf = requestAnimationFrame(() => el?.classList.add("open"));
    const on = () => measure();
    window.addEventListener("resize", on);
    window.addEventListener("scroll", on, true);
    const ro = typeof ResizeObserver !== "undefined" && shell.current ? new ResizeObserver(on) : null;
    if (ro && shell.current) ro.observe(shell.current);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", on);
      window.removeEventListener("scroll", on, true);
      ro?.disconnect();
    };
  }, [measure, shell]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
      anchorRef.current?.querySelector<HTMLElement>("button, [href], input")?.focus?.();
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (shell.current?.contains(t) || anchorRef.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose, anchorRef, shell]);

  const style: CSSProperties = {
    position: "fixed",
    zIndex: 45,
    width: `min(${width}px, calc(100vw - ${MARGIN * 2}px))`,
    left: pos ? pos.left : 0,
    top: pos ? pos.top : 0,
    visibility: pos ? "visible" : "hidden",
    ["--pointer" as string]: pos ? `${pos.pointer}px` : "50%",
  };

  return createPortal(
    <div ref={shell} className="lg-pop-shell" data-placement={pos?.placement ?? placement} style={style} id={id}>
      <GlassCard material="clear" tint={0.93} blur={12} className="lg-pop rounded-[20px]" role="dialog" aria-label={label}>
        <div className="lg-pop-in">{children}</div>
      </GlassCard>
      <i className="lg-pop-pointer" aria-hidden="true" />
    </div>,
    document.body,
  );
}

/* ---------- Content: sections of choices (list, two columns, icon grid, photo strip) ---------- */

export type PopItem = {
  value: string;
  label: string;
  count?: number;
  checked?: boolean;
  /** Icon element for the icon layouts. */
  icon?: ReactNode;
  /** Photo URL for the photo layout. */
  img?: string;
};

export type PopSection = {
  id: string;
  heading?: string;
  layout?: "list" | "grid2" | "icons" | "suggest" | "photos";
  role?: "radiogroup" | "group";
  items: readonly PopItem[];
  /** Collapsed behind one link with this label; the link opens the choices. */
  fold?: string;
};

export function PopoverSections({ sections, onPick }: { sections: readonly PopSection[]; onPick: (sectionId: string, value: string) => void }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const strip = useRef<HTMLDivElement>(null);
  // The photo strip starts with the chosen photo in view.
  useEffect(() => {
    const el = strip.current;
    const on = el?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (el && on) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2);
  }, []);
  return (
    <>
      {sections.map((sec, i) => (
        <div className="lg-pop-sec" key={`${sec.id}-${i}`}>
          {sec.heading ? <h2>{sec.heading}</h2> : null}
          {sec.fold ? (
            <button type="button" className="lg-pop-fold" aria-expanded={!!open[sec.id]} onClick={() => setOpen((o) => ({ ...o, [sec.id]: !o[sec.id] }))}>
              <span>{sec.fold}</span>
              <ChevronGlyph className={open[sec.id] ? "lg-pop-chev up" : "lg-pop-chev"} />
            </button>
          ) : null}
          {!sec.fold || open[sec.id] ? (
            <div ref={sec.layout === "photos" ? strip : undefined} className={`lg-pop-${sec.layout ?? "list"}`} role={sec.role ?? "group"} aria-label={sec.heading ?? sec.fold}>
              {sec.items.map((it) => {
                const pick = () => onPick(sec.id, it.value);
                if (sec.layout === "icons" || sec.layout === "suggest") {
                  return (
                    <button key={it.value} type="button" role="radio" aria-checked={!!it.checked} aria-label={it.label} title={it.label} className="lg-pop-ic" onClick={pick}>
                      {it.icon}
                    </button>
                  );
                }
                if (sec.layout === "photos") {
                  return (
                    <button key={it.value} type="button" role="radio" aria-checked={!!it.checked} aria-label={it.label} title={it.label} className="lg-pop-ph" style={{ backgroundImage: `url(${it.img})` }} onClick={pick} />
                  );
                }
                return (
                  <button
                    key={it.value}
                    type="button"
                    role={sec.role === "radiogroup" ? "radio" : undefined}
                    aria-checked={sec.role === "radiogroup" ? !!it.checked : undefined}
                    className="lg-pop-opt"
                    onClick={pick}
                  >
                    <span>{it.label}</span>
                    {it.count ? <span className="lg-pop-n">{it.count}</span> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ))}
    </>
  );
}
