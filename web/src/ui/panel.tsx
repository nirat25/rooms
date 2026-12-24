"use client";

import { Component, type CSSProperties, type ReactNode, type RefObject, createRef } from "react";
import { clamp01, PANEL_FADE_MS, PANEL_MORPH_MS, smooth, springEase } from "./motion";
import { useReducedMotion } from "./motion-context";
import "./parts.css";

export type PanelProps = {
  /**
   * Names the current view ("decisions", "tasks"). When it changes, the frame springs from its old
   * rectangle (width, height and position) to the new one while the old content fades out and the new content fades in.
   * Reduced motion: no size animation, fades only.
   */
  viewKey: string;
  /** CSS width of the frame for this view, for example "var(--pw-tasks)". */
  width?: string;
  /** CSS height of the frame for this view, for example "100%" (the stage's full height). Leave out to fit the content. */
  height?: string;
  /** Where the frame sits in the stage: "center" (default) or "end" (docked to the right edge). */
  placement?: "center" | "end";
  /** CSS min-height for this view, for example "70%" or "420px". */
  minHeight?: string;
  /** CSS max-height (default 100% of the parent). Give the parent a height. */
  maxHeight?: string;
  /** Header title (the view name). Leave out to draw no header. */
  title?: ReactNode;
  /** Small muted line beside the title. */
  caption?: ReactNode;
  /** Header slot on the right: buttons, a count, a search toggle. */
  actions?: ReactNode;
  /** Scroll inside the body (default true). */
  scroll?: boolean;
  /** Fade the bottom edge while more content waits below, so cut-off content reads as scrollable. */
  fade?: boolean;
  className?: string;
  children?: ReactNode;
};

type Snapshot = { w0: number; h0: number; x0: number; y0: number; ghost: HTMLElement } | null;

type ClassProps = PanelProps & { reduced: boolean };

/**
 * Class component on purpose: getSnapshotBeforeUpdate is the one place that sees the old DOM
 * before React replaces it, which is what the cross-fade needs.
 */
class PanelMorph extends Component<ClassProps> {
  frame: RefObject<HTMLElement | null> = createRef<HTMLElement>();
  body: RefObject<HTMLDivElement | null> = createRef<HTMLDivElement>();
  raf = 0;
  ghost: HTMLElement | null = null;
  stopFade: (() => void) | null = null;

  /** Marks the scroll area with data-more while content is cut off below it. */
  watchFade() {
    this.stopFade?.();
    this.stopFade = null;
    const sc = this.props.fade ? this.body.current?.querySelector<HTMLElement>(":scope > .rm-scroll") : null;
    if (!sc) return;
    const update = () => {
      if (sc.scrollHeight - sc.scrollTop - sc.clientHeight > 6) sc.setAttribute("data-more", "");
      else sc.removeAttribute("data-more");
    };
    sc.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    ro?.observe(sc);
    for (const child of Array.from(sc.children)) ro?.observe(child);
    update();
    this.stopFade = () => {
      sc.removeEventListener("scroll", update);
      ro?.disconnect();
      sc.removeAttribute("data-more");
    };
  }

  componentDidMount() {
    this.watchFade();
  }

  getSnapshotBeforeUpdate(prev: ClassProps): Snapshot {
    const frame = this.frame.current;
    const body = this.body.current;
    if (!frame || !body || prev.viewKey === this.props.viewKey) return null;
    const w0 = frame.offsetWidth;
    const h0 = frame.offsetHeight;
    const box = frame.getBoundingClientRect();
    const ghost = body.cloneNode(true) as HTMLElement;
    ghost.removeAttribute("id");
    ghost.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    return { w0, h0, x0: box.left, y0: box.top, ghost };
  }

  componentDidUpdate(_prev: ClassProps, _state: unknown, snap: Snapshot) {
    this.watchFade();
    if (!snap) return;
    this.finish(); // an interrupted morph: drop its ghost and explicit sizes first
    const frame = this.frame.current;
    const body = this.body.current;
    if (!frame || !body) return;
    const { w0, h0, x0, y0, ghost } = snap;
    // Size and place of the new view.
    frame.style.width = this.props.width ?? "";
    frame.style.height = this.props.height ?? "";
    frame.style.transform = "";
    const w1 = frame.offsetWidth;
    const h1 = frame.offsetHeight;
    const end = frame.getBoundingClientRect();
    const x1 = end.left;
    const y1 = end.top;

    ghost.classList.add("rm-ghost");
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("inert", "");
    ghost.style.width = `${w0}px`;
    frame.appendChild(ghost);
    this.ghost = ghost;

    const reduced = this.props.reduced;
    const D = reduced ? PANEL_FADE_MS : PANEL_MORPH_MS;
    const t0 = performance.now();
    const paint = (t: number) => {
      if (reduced) {
        ghost.style.opacity = String(1 - smooth(0, 0.9, t));
        body.style.opacity = String(smooth(0.1, 1, t));
        return;
      }
      const e = springEase(t);
      frame.style.width = `${(w0 + (w1 - w0) * e).toFixed(2)}px`;
      frame.style.height = `${(h0 + (h1 - h0) * e).toFixed(2)}px`;
      // The frame's rectangle runs from where it was to where it will rest: shift it by what layout alone would not do.
      frame.style.transform = "";
      const at = frame.getBoundingClientRect();
      const dx = x0 + (x1 - x0) * e - at.left;
      const dy = y0 + (y1 - y0) * e - at.top;
      if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) frame.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
      ghost.style.opacity = String(1 - smooth(0, 0.5, t));
      body.style.opacity = String(smooth(0.3, 0.85, t));
    };
    paint(0);
    const loop = (now: number) => {
      const t = clamp01((now - t0) / D);
      paint(t);
      if (t < 1) this.raf = requestAnimationFrame(loop);
      else this.finish();
    };
    this.raf = requestAnimationFrame(loop);
  }

  componentWillUnmount() {
    this.stopFade?.();
    this.finish();
  }

  finish() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ghost?.remove();
    this.ghost = null;
    const frame = this.frame.current;
    const body = this.body.current;
    if (frame) {
      // React owns the width prop; put it back rather than clearing it.
      frame.style.width = this.props.width ?? "";
      frame.style.height = this.props.height ?? "";
      frame.style.transform = "";
    }
    if (body) body.style.opacity = "";
  }

  render() {
    const { width, height, placement = "center", minHeight, maxHeight, title, caption, actions, scroll = true, className = "", children, viewKey } = this.props;
    const style: CSSProperties = { width, height, minHeight, maxHeight: maxHeight ?? "100%" };
    const hasHeader = title != null || actions != null;
    return (
      <section ref={this.frame} className={`rm-frame ${className}`} data-view={viewKey} data-placement={placement} data-fit={height ? undefined : ""} style={style}>
        <div ref={this.body} className="rm-panel-body">
          {hasHeader ? (
            <header className="rm-phead">
              <div className="rm-phead-l">
                {title != null ? <h2>{title}</h2> : null}
                {caption ? <span className="rm-cap">{caption}</span> : null}
              </div>
              {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
            </header>
          ) : null}
          {scroll ? <div className="rm-scroll">{children}</div> : children}
        </div>
      </section>
    );
  }
}

/** A solid reading sheet with a header slot and a size per view that morphs on a spring. Never glass. */
export function Panel(props: PanelProps) {
  const reduced = useReducedMotion();
  return <PanelMorph {...props} reduced={reduced} />;
}
