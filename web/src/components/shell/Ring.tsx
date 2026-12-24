"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { DiscStack, RoomIcon, ROOM_PLATES, StatusMark, useReducedMotion, useSpringy } from "@/ui";
import type { HallwayRoom } from "@/lib/shell-api";
import { LockGlyph, PencilGlyph } from "./glyphs";

const P = 1000; // perspective in px; keep in step with .hw-stage in hallway.css
const STIFF = 125;
const DAMP = 16;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const roomStats = (r: HallwayRoom) => {
  if (r.openDecisions === 0 && r.openTasks === 0) return "No open decisions or tasks";
  const d = r.openDecisions === 0 ? "No open decisions" : `${r.openDecisions} ${r.openDecisions === 1 ? "decision" : "decisions"}`;
  const t = r.openTasks === 0 ? "no open tasks" : `${r.openTasks} ${r.openTasks === 1 ? "task" : "tasks"} open`;
  return `${d} · ${t}`;
};

export const toDisc = (p: { id: string; name: string; initials: string; colorIndex: number }) => ({ id: p.id, name: p.name, initials: p.initials, tone: p.colorIndex });

/** The room that opens in front: the one with the most going on (waiting on you, then open decisions and tasks). Ties keep list order. */
export function mostActive(rooms: readonly HallwayRoom[]): number {
  let best = 0;
  let score = -1;
  rooms.forEach((r, i) => {
    const s = r.waitingOnYou * 1000 + r.openDecisions * 10 + r.openTasks;
    if (s > score) {
      score = s;
      best = i;
    }
  });
  return best;
}

const latestLine = (r: HallwayRoom) => (r.latest ? `${r.latest.who}: ${r.latest.text}` : "No messages yet");

function EnterPill({ name, onEnter }: { name: string; onEnter: () => void }) {
  const ref = useSpringy<HTMLButtonElement>({ press: true, hover: true });
  return (
    <button
      ref={ref}
      type="button"
      className="rm-act hw-enter"
      aria-label={`Enter room ${name}`}
      onClick={(e) => {
        e.stopPropagation();
        onEnter();
      }}
    >
      Enter room <span aria-hidden="true">→</span>
    </button>
  );
}

/**
 * The room ring: real 3D perspective, five cards at most in view, one in front. Turn with drag,
 * wheel, swipe or the arrow keys; Enter or a click on the front card walks in. Reduced motion
 * skips the spin and fades instead.
 */
export function Ring({
  rooms,
  canManageIdentity,
  narrow,
  onEnter,
  onChange,
}: {
  rooms: HallwayRoom[];
  canManageIdentity: boolean;
  narrow: boolean;
  onEnter: (room: HallwayRoom) => void;
  onChange: (room: HallwayRoom, card: HTMLElement) => void;
}) {
  const N = rooms.length;
  const reduced = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const cards = useRef<Array<HTMLDivElement | null>>([]);
  const start = useMemo(() => mostActive(rooms), [rooms]);
  const x = useRef(start); // the drawn position, in cards (a float while turning)
  const v = useRef(0);
  const raf = useRef(0);
  const shown = useRef(start); // the card last drawn, so a reduced-motion fade runs only on a change
  const drag = useRef<{ id: number; startX: number; from: number; moved: boolean } | null>(null);
  const wheel = useRef({ acc: 0, locked: false });
  const [target, setTarget] = useState(start); // the card the ring is turning to (unbounded integer)
  const [menuFor, setMenuFor] = useState<string | null>(null); // the room whose "..." menu is open
  const menuBtn = useRef<HTMLButtonElement | null>(null);
  const front = N ? ((target % N) + N) % N : 0;

  const draw = useCallback(() => {
    const el = stage.current;
    if (!el || N === 0) return;
    const W = el.clientWidth;
    const wide = W >= 720;
    const R = wide ? Math.min(660, W * 0.47) : 0;
    const k = wide ? Math.max(0.5, R / 660) : 1;
    const T = wide
      ? { xs: [0, 0.26, 0.41, 0.52], z: [90 * k, -263 * k, -560 * k, -800 * k], ang: [0, 26, 34, 38] }
      : { xs: [0, 0.86, 1.15, 1.3], z: [40, -170, -300, -400], ang: [0, 24, 30, 34] };
    const lerp = (arr: number[], ad: number) => {
      const i = Math.min(2, Math.floor(ad));
      const f = Math.min(1, ad - i);
      return arr[i] + (arr[i + 1] - arr[i]) * f;
    };
    const half = (cards.current.find(Boolean)?.offsetWidth ?? 0) / 2;
    cards.current.forEach((c, i) => {
      if (!c) return;
      let dd = (((i - x.current) % N) + N) % N;
      if (dd > N / 2) dd -= N;
      const ad = Math.abs(dd);
      const sg = dd < 0 ? -1 : 1;
      const z = lerp(T.z, ad);
      const sc = P / (P - z);
      const base = wide ? W : c.offsetWidth;
      const px = (sg * lerp(T.xs, ad) * base) / sc;
      const face = -sg * lerp(T.ang, ad);
      const wob = Math.max(-3, Math.min(3, v.current * 1.2));
      // The card itself only moves in depth; the turn shows on the photo alone, so names and text stay flat and readable.
      c.style.transform = `translateX(${px.toFixed(1)}px) translateZ(${z.toFixed(1)}px)`;
      const turn = face + wob;
      const rad = (Math.abs(turn) * Math.PI) / 180;
      c.style.setProperty("--face", `${turn.toFixed(2)}deg`);
      // The turned photo grows just enough that its far edge still reaches the card's edge (700px: the photo's perspective).
      c.style.setProperty("--fill", (700 / (700 * Math.cos(rad) - half * Math.sin(rad))).toFixed(3));
      // Only the front card and its two neighbours stay: cards further out would show a clipped name.
      // On a phone the front card shows a sliver of each neighbour at the edges; further cards fade out.
      const op = wide ? 1 - smooth(1.55, 2.0, ad) : 1 - smooth(1.2, 1.7, ad);
      const side = ad < 0.05 ? "" : sg < 0 ? "l" : "r";
      if (c.dataset.side !== side) c.dataset.side = side;
      c.style.opacity = op.toFixed(3);
      c.style.zIndex = String(Math.round(100 - ad * 10));
      c.style.pointerEvents = op < 0.2 ? "none" : "auto";
      // Depth dims the photo only: the name's strip stays the same cream as the front card.
      c.style.setProperty("--dim", ad < 0.05 ? "none" : `brightness(${(1 - 0.13 * Math.min(ad, 1) - 0.15 * Math.max(0, Math.min(ad - 1, 1))).toFixed(3)})`);
    });
  }, [N]);

  // Move toward `target`: a spring, or a straight jump when motion is reduced.
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    if (N === 0) return;
    if (reduced) {
      // No turn: the ring is redrawn in place and the stage fades up, so the change reads as a fade.
      const changed = shown.current !== target;
      shown.current = target;
      x.current = target;
      v.current = 0;
      draw();
      if (changed) stage.current?.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
      return;
    }
    shown.current = target;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const a = STIFF * (target - x.current) - DAMP * v.current;
      v.current += a * dt;
      x.current += v.current * dt;
      draw();
      if (Math.abs(v.current) < 0.02 && Math.abs(target - x.current) < 0.003) {
        x.current = target;
        v.current = 0;
        draw();
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [target, reduced, draw, N]);

  // First paint and resize.
  useLayoutEffect(() => {
    draw();
    const el = stage.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw, rooms]);

  // Keep the front card valid when the list changes (filter, floor).
  const ids = useMemo(() => rooms.map((r) => r.id).join("|"), [rooms]);
  const idsRef = useRef(ids);
  useEffect(() => {
    if (idsRef.current === ids) return;
    idsRef.current = ids;
    x.current = start;
    v.current = 0;
    setTarget(start);
  }, [ids, start]);

  const turn = (by: number) => {
    setMenuFor(null);
    setTarget((t) => t + by);
  };
  const nearest = (i: number) => {
    // The shortest way round to card i.
    const cur = Math.round(x.current);
    let d = (((i - cur) % N) + N) % N;
    if (d > N / 2) d -= N;
    return cur + d;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      turn(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      turn(-1);
    } else if (e.key === "Home") {
      e.preventDefault();
      setTarget(nearest(0));
    } else if (e.key === "End") {
      e.preventDefault();
      setTarget(nearest(N - 1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onEnter(rooms[front]);
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const w = wheel.current;
    w.acc += d;
    if (!w.locked && Math.abs(w.acc) > 40) {
      turn(w.acc > 0 ? 1 : -1);
      w.acc = 0;
      w.locked = true;
      setTimeout(() => {
        w.locked = false;
        w.acc = 0;
      }, 260);
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { id: e.pointerId, startX: e.clientX, from: x.current, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      cancelAnimationFrame(raf.current);
      stage.current?.setPointerCapture(e.pointerId);
    }
    if (d.moved) {
      const per = Math.max(120, (stage.current?.clientWidth ?? 800) * 0.26);
      x.current = d.from - dx / per;
      v.current = 0;
      draw();
    }
  };
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.moved) {
      const dx = e.clientX - d.startX;
      const flick = Math.abs(dx) > 40 ? Math.sign(-dx) : 0;
      const dest = Math.round(x.current);
      setTarget(dest === Math.round(d.from) && flick ? dest + flick : dest);
    }
  };
  // A drag must not count as a click on a card.
  const swallowClick = useRef(false);
  const onClickCapture = (e: MouseEvent) => {
    if (swallowClick.current) {
      e.stopPropagation();
      swallowClick.current = false;
    }
  };
  const onPointerUpCapture = () => {
    swallowClick.current = !!drag.current?.moved;
    if (swallowClick.current) setTimeout(() => (swallowClick.current = false), 0);
  };

  if (N === 0) return null;
  return (
    <>
      <div
        ref={stage}
        className="hw-stage"
        role="group"
        aria-roledescription="carousel"
        aria-label="Rooms. Use the left and right arrow keys to turn the ring, and Enter to go in."
        tabIndex={0}
        data-reduced={reduced || undefined}
        onKeyDown={onKeyDown}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerUpCapture={onPointerUpCapture}
        onClickCapture={onClickCapture}
      >
        {rooms.map((r, i) => {
          const plate = ROOM_PLATES.find((p) => p.src === r.plate);
          const isFront = i === front;
          return (
            <div
              key={r.id}
              ref={(el) => {
                cards.current[i] = el;
              }}
              className="hw-card"
              data-front={isFront}
              data-room={r.slug}
              role="group"
              aria-roledescription="slide"
              aria-label={`${r.name}, ${i + 1} of ${N}`}
              aria-hidden={isFront ? undefined : true}
              onClick={() => (isFront ? onEnter(r) : setTarget(nearest(i)))}
            >
              <div className="hw-in">
                <div className="hw-win">
                  <div className="hw-ph" style={{ backgroundImage: `url(${r.plate})`, backgroundPosition: plate?.pos, backgroundSize: plate?.size }} />
                  {r.peopleOnly ? (
                    <span className="hw-lock">
                      <LockGlyph /> Humans only
                    </span>
                  ) : null}
                </div>
                <div className="hw-t">
                  <div className="hw-head">
                    <h2 className="hw-n">
                      <span className="hw-n-ic" aria-hidden="true">
                        <RoomIcon name={r.icon} size={22} />
                      </span>
                      <span>{r.name}</span>
                    </h2>
                    {isFront && canManageIdentity && r.canManage ? (
                      <span
                        className="hw-menuwrap"
                        onKeyDown={(e) => {
                          if (e.key === "Escape" && menuFor === r.id) {
                            e.stopPropagation();
                            setMenuFor(null);
                            menuBtn.current?.focus();
                          }
                        }}
                        onBlur={(e) => {
                          if (menuFor === r.id && !e.currentTarget.contains(e.relatedTarget as Node | null)) setMenuFor(null);
                        }}
                      >
                        <button
                          ref={menuBtn}
                          type="button"
                          className="hw-change"
                          aria-haspopup="menu"
                          aria-expanded={menuFor === r.id}
                          aria-label={`More for ${r.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuFor((cur) => (cur === r.id ? null : r.id));
                          }}
                        >
                          <span aria-hidden="true">&hellip;</span>
                        </button>
                        {menuFor === r.id ? (
                          <div className="hw-menu" role="menu" aria-label={`More for ${r.name}`}>
                            <button
                              type="button"
                              role="menuitem"
                              className="hw-menuitem"
                              autoFocus
                              onClick={(e) => {
                                e.stopPropagation();
                                const card = (e.currentTarget as HTMLElement).closest<HTMLElement>(".hw-card");
                                setMenuFor(null);
                                if (card) onChange(r, card);
                              }}
                            >
                              <PencilGlyph /> Change icon or photo
                            </button>
                          </div>
                        ) : null}
                      </span>
                    ) : null}
                  </div>
                  <div className="hw-more" data-open={isFront}>
                    <div className="hw-more-in" inert={!isFront}>
                      {r.waitingOnYou > 0 ? <StatusMark large>Waiting on you</StatusMark> : null}
                      <p className="hw-s1">{roomStats(r)}</p>
                      <p className="hw-s2">{latestLine(r)}</p>
                      <div className="hw-foot">
                        <span className="hw-ppl">
                          <DiscStack people={r.people.map(toDisc)} max={narrow ? 2 : 3} ring="var(--sheet)" />
                          {narrow ? null : <span className="hw-ppl-n">{r.people.length === 1 ? "1 person" : `${r.people.length} people`}</span>}
                        </span>
                        <EnterPill name={r.name} onEnter={() => onEnter(r)} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="hw-sh" aria-hidden="true" />
            </div>
          );
        })}
      </div>
      <p className="hw-cap" aria-live="polite">
        {front + 1} of {N}
      </p>
    </>
  );
}
