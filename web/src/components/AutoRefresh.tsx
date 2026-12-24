"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export interface AutoRefreshProps {
  team: string;
  room: string;
  initialRev: string;
  minMs?: number;
  maxMs?: number;
  idleAfterMs?: number;
}

const DEFAULT_MIN_MS = 5_000;
const DEFAULT_MAX_MS = 60_000;
const DEFAULT_IDLE_AFTER_MS = 300_000;
const WAKE_THROTTLE_MS = 1_500;

/** Exponential backoff clamped between `minMs` and `maxMs`. */
export function nextPollDelay(currentMs: number, minMs: number, maxMs: number): number {
  return Math.min(maxMs, Math.max(minMs, Math.round(currentMs * 2)));
}

/**
 * Polls `/api/rooms/rev` with `If-None-Match` and triggers `router.refresh()` only
 * when the room revision changes. Backs off up to `maxMs` when quiet, pauses after
 * `idleAfterMs` without user activity, and wakes immediately on focus/visibility/online.
 */
export function AutoRefresh({
  team,
  room,
  initialRev,
  minMs = DEFAULT_MIN_MS,
  maxMs = DEFAULT_MAX_MS,
  idleAfterMs = DEFAULT_IDLE_AFTER_MS,
}: AutoRefreshProps) {
  const router = useRouter();
  const lastRevRef = useRef(initialRev);
  const delayRef = useRef(minMs);

  // Sync the rendered revision only when the server render actually delivers it,
  // so an aborted or failed router.refresh() retries on the next tick.
  useEffect(() => {
    lastRevRef.current = initialRev;
    delayRef.current = minMs;
  }, [initialRev, minMs]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;
    let stopped = false;
    let idlePaused = false;
    let lastActivity = Date.now();
    let lastCheck = 0;

    delayRef.current = minMs;

    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const abortInFlight = () => {
      if (controller) {
        controller.abort();
        controller = null;
      }
    };

    const schedule = (ms: number) => {
      clearTimer();
      if (stopped || idlePaused || document.visibilityState !== "visible") return;
      timer = setTimeout(() => {
        void check();
      }, ms);
    };

    const check = async () => {
      clearTimer();
      if (stopped || document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;

      const now = Date.now();
      if (now - lastActivity >= idleAfterMs) {
        idlePaused = true;
        return;
      }

      lastCheck = now;
      abortInFlight();
      const ac = new AbortController();
      controller = ac;

      const url = `/api/rooms/rev?team=${encodeURIComponent(team)}&room=${encodeURIComponent(room)}`;
      try {
        const res = await fetch(url, {
          cache: "no-store",
          headers: { "if-none-match": `W/"${lastRevRef.current}"` },
          signal: ac.signal,
        });
        if (ac.signal.aborted || stopped) return;

        if (res.status === 401 || res.status === 404) {
          stopped = true;
          clearTimer();
          return;
        }

        // fetch() sets res.ok === false for 304 Not Modified; handle 304 first.
        if (res.status === 304) {
          delayRef.current = nextPollDelay(delayRef.current, minMs, maxMs);
          schedule(delayRef.current);
          return;
        }

        if (res.ok) {
          const body = (await res.json()) as { rev?: unknown };
          if (typeof body.rev === "string" && body.rev !== lastRevRef.current) {
            delayRef.current = minMs;
            router.refresh();
            schedule(minMs);
            return;
          }
        }

        delayRef.current = nextPollDelay(delayRef.current, minMs, maxMs);
        schedule(delayRef.current);
      } catch (err) {
        if ((err as { name?: string } | null)?.name === "AbortError" || stopped) return;
        delayRef.current = nextPollDelay(delayRef.current, minMs, maxMs);
        schedule(delayRef.current);
      } finally {
        if (controller === ac) controller = null;
      }
    };

    const wake = () => {
      if (stopped || document.visibilityState !== "visible") return;
      lastActivity = Date.now();
      idlePaused = false;
      delayRef.current = minMs;
      const sinceLast = Date.now() - lastCheck;
      if (sinceLast >= WAKE_THROTTLE_MS) {
        void check();
      } else {
        schedule(Math.max(minMs, WAKE_THROTTLE_MS - sinceLast));
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        wake();
      } else {
        clearTimer();
        abortInFlight();
      }
    };

    const onFocus = () => wake();
    const onOnline = () => wake();
    const onActivity = () => {
      lastActivity = Date.now();
      if (idlePaused && document.visibilityState === "visible" && !stopped) {
        wake();
      }
    };

    if (document.visibilityState === "visible") schedule(minMs);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"] as const) {
      window.addEventListener(ev, onActivity, { passive: true });
    }

    return () => {
      stopped = true;
      clearTimer();
      abortInFlight();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"] as const) {
        window.removeEventListener(ev, onActivity);
      }
    };
  }, [team, room, minMs, maxMs, idleAfterMs, router]);

  return null;
}
