"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { MIN_DELAY_MS, nextDelay, wakeDelay } from "@/lib/refresh-schedule";

export interface AutoRefreshProps {
  team: string;
  room: string;
  initialRev: string;
}

/** A request that has not answered by now is dropped, so it cannot stall polling. */
const REQUEST_TIMEOUT_MS = 15_000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "scroll"] as const;
// Capture, because scrolling an inner pane does not bubble to the window.
const ACTIVITY_OPTIONS = { capture: true, passive: true } as const;

/**
 * Polls `/api/rooms/rev` with `If-None-Match` and triggers `router.refresh()` when the
 * room revision changes, or once when the room is no longer readable (401/404).
 * Timing lives in `@/lib/refresh-schedule`. Hidden tabs do not poll.
 */
export function AutoRefresh({ team, room, initialRev }: AutoRefreshProps) {
  const router = useRouter();
  const lastRevRef = useRef(initialRev);
  const delayRef = useRef(MIN_DELAY_MS);

  // Sync the rendered revision only when the server render actually delivers it,
  // so an aborted or failed router.refresh() retries on the next tick.
  useEffect(() => {
    lastRevRef.current = initialRev;
    delayRef.current = MIN_DELAY_MS;
  }, [initialRev]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let dueAt = 0;
    let controller: AbortController | null = null;
    let requestTimeout: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let active = false;
    let lastActivity = Date.now();
    // The server render counts as the first check.
    let lastCheck = Date.now();

    delayRef.current = MIN_DELAY_MS;

    const hidden = () => document.visibilityState !== "visible";

    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const abortInFlight = () => {
      if (requestTimeout !== null) clearTimeout(requestTimeout);
      controller?.abort();
      controller = null;
    };

    const schedule = (ms: number) => {
      clearTimer();
      dueAt = Date.now() + ms;
      timer = setTimeout(() => {
        timer = null;
        void check();
      }, ms);
    };

    const check = async () => {
      clearTimer();
      if (stopped || controller || hidden() || navigator.onLine === false) return;

      lastCheck = Date.now();
      const woken = active;
      active = false;
      const ac = new AbortController();
      controller = ac;
      requestTimeout = setTimeout(() => ac.abort(), REQUEST_TIMEOUT_MS);

      const url = `/api/rooms/rev?team=${encodeURIComponent(team)}&room=${encodeURIComponent(room)}`;
      let changed = false;
      let gone = false;
      try {
        const res = await fetch(url, {
          cache: "no-store",
          headers: { "if-none-match": `W/"${lastRevRef.current}"` },
          signal: ac.signal,
        });
        gone = res.status === 401 || res.status === 404;
        // res.ok is false for 304 Not Modified, which means unchanged.
        if (res.ok) {
          const body = (await res.json()) as { rev?: unknown };
          changed = typeof body.rev === "string" && body.rev !== lastRevRef.current;
        }
      } catch {
        // Network error or timeout: back off like an unchanged check.
      }
      // Hidden or unmounted while waiting: this answer is no longer wanted.
      if (controller !== ac) return;
      abortInFlight();

      if (gone) {
        // Signed out or removed: let the server redirect or show "not found".
        stopped = true;
        router.refresh();
        return;
      }
      if (changed) router.refresh();

      const next = nextDelay({
        lastMs: delayRef.current,
        changed,
        activity: woken || active,
        hidden: hidden(),
        quietMs: Date.now() - lastActivity,
      });
      if (next === null) return;
      delayRef.current = next;
      schedule(next);
    };

    /** The person did something: go back to the fastest step and check now. */
    const wake = () => {
      if (stopped || hidden()) return;
      const now = Date.now();
      lastActivity = now;
      active = true;
      delayRef.current = MIN_DELAY_MS;
      if (controller) return; // The request in flight is the immediate check.
      const wait = wakeDelay(now, lastCheck);
      if (wait === 0) void check();
      else if (timer === null || dueAt > now + wait) schedule(wait);
    };

    const onVisibility = () => {
      if (hidden()) {
        clearTimer();
        abortInFlight();
      } else {
        wake();
      }
    };

    if (!hidden()) schedule(MIN_DELAY_MS);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    for (const ev of ACTIVITY_EVENTS) window.addEventListener(ev, wake, ACTIVITY_OPTIONS);

    return () => {
      stopped = true;
      clearTimer();
      abortInFlight();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
      for (const ev of ACTIVITY_EVENTS) window.removeEventListener(ev, wake, ACTIVITY_OPTIONS);
    };
  }, [team, room, router]);

  return null;
}
