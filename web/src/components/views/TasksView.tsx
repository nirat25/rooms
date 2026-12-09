"use client";

import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Disc, GlassButton, useReducedMotion } from "@/ui";
import { claimTaskAction, completeTaskAction, releaseTaskAction, type FormState } from "@/server/actions";
import type { Actor, TaskCard, TasksData } from "@/server/view-types";
import "./tasks/tasks.css";

type Kind = "claim" | "release" | "complete";
const ACTIONS: Record<Kind, (prev: FormState, fd: FormData) => Promise<FormState>> = {
  claim: claimTaskAction,
  release: releaseTaskAction,
  complete: completeTaskAction,
};

const dm = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

function whenText(t: TaskCard): string {
  if (t.status === "done") return t.doneAt ? dm(t.doneAt) : "";
  if (t.status === "claimed") return t.claimedAt ? `Since ${dm(t.claimedAt)}` : "";
  return t.ageDays === 0 ? "Open today" : `Open ${days(t.ageDays)}`;
}

function Who({ a }: { a: Actor }) {
  return (
    <>
      <Disc initials={a.initials} tone={a.colorIndex} id={a.personId} size="sm" />
      <span title={a.ai ? `${a.name} with ${a.ai.vendor} on ${a.ai.machine}` : a.name}>{a.text}</span>
    </>
  );
}

export function TasksView({ data }: { data: TasksData }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [pending, start] = useTransition();
  const [doneOpen, setDoneOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [lost, setLost] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const rects = useRef(new Map<string, DOMRect>());
  const focusRef = useRef<{ id: string; from: TaskCard["status"] } | null>(null);

  const all = data.sections.flatMap((s) => s.tasks);
  const lostTask = lost ? all.find((t) => t.id === lost) : undefined;
  const lostMessage = lostTask?.holder ? `${lostTask.holder.name.split(" ")[0]} claimed this first.` : "Someone claimed this first.";

  // Move rows with a short spring (FLIP); reduced motion fades the moved rows instead. Then restore focus.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const next = new Map<string, DOMRect>();
    el.querySelectorAll<HTMLElement>("[data-task-id]").forEach((row) => {
      const id = row.dataset.taskId!;
      const r = row.getBoundingClientRect();
      next.set(id, r);
      const was = rects.current.get(id);
      if (!was || typeof row.animate !== "function") return;
      const dy = was.top - r.top;
      if (Math.abs(dy) < 2) return;
      if (reduced) row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
      else row.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3,1.35,.5,1)" });
    });
    rects.current = next;
    const f = focusRef.current;
    const now = f ? all.find((t) => t.id === f.id) : undefined;
    if (f && (!now || now.status !== f.from)) {
      focusRef.current = null;
      const fid = f.id;
      const row = el.querySelector<HTMLElement>(`[data-task-id="${fid}"]`);
      const target = row?.querySelector<HTMLElement>("button") ?? row ?? el.querySelector<HTMLElement>("[data-fold]");
      target?.focus();
    }
  });

  function run(kind: Kind, t: TaskCard) {
    if (pending) return;
    const fd = new FormData();
    fd.set("team", data.team.slug);
    fd.set("room", data.room.slug);
    fd.set("item", t.id);
    focusRef.current = { id: t.id, from: t.status };
    setLost(null);
    start(async () => {
      const res = await ACTIONS[kind]({}, fd);
      if (res.error) {
        focusRef.current = null;
        if (kind === "claim") {
          setLost(t.id);
          setStatus("");
        } else setStatus(res.error);
      } else setStatus(res.ok ?? "");
      router.refresh();
    });
  }

  return (
    <div className="tk" ref={root} data-ready="">
      <div role="status" aria-live="polite" className={status ? "tk-msg" : "tk-sr"}>
        {status}
      </div>
      {lost ? (
        <p role="alert" className="tk-msg">
          {lostMessage}
        </p>
      ) : null}
      {all.length === 0 ? <p className="tk-none">No tasks yet.</p> : null}
      {data.sections.map((s) => {
        if (s.count === 0 && s.key !== "unclaimed") return null;
        const folded = s.folded && !doneOpen;
        return (
          <section key={s.key} aria-label={s.title}>
            <h3 className="tk-sec">
              {s.folded ? (
                <button type="button" className="tk-fold" data-fold="" aria-expanded={!folded} onClick={() => setDoneOpen((o) => !o)}>
                  {s.title}
                  <span className="tk-ct">{s.count}</span>
                  <span className="tk-chev" aria-hidden="true">
                    ▾
                  </span>
                </button>
              ) : (
                <>
                  {s.title}
                  <span className="tk-ct">{s.count}</span>
                </>
              )}
            </h3>
            {s.count === 0 && all.length > 0 ? <p className="tk-none">Nothing unclaimed.</p> : null}
            {folded ? null : (
              <ul className="tk-list">
                {s.tasks.map((t) => (
                  <li key={t.id} className="tk-row" data-task-id={t.id} data-item-ref={t.ref} data-done={t.status === "done"} tabIndex={-1}>
                    <div className="tk-main">
                      <span className="tk-title">{t.title}</span>
                      {t.note ? <span className="tk-note">{t.note}</span> : null}
                      {t.stale ? <span className="tk-stale">No update for {days(t.ageDays)}</span> : null}
                      {t.can.release || (t.can.complete && t.status === "claimed") ? (
                        <div className="tk-acts">
                          {t.can.complete ? (
                            <GlassButton size="sm" variant="quiet" disabled={pending} aria-label={`Mark done: ${t.title}`} onClick={() => run("complete", t)}>
                              Mark done
                            </GlassButton>
                          ) : null}
                          {t.can.release ? (
                            <GlassButton size="sm" variant="quiet" disabled={pending} aria-label={`Release: ${t.title}`} onClick={() => run("release", t)}>
                              Release
                            </GlassButton>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <div className="tk-who">
                      {t.holder ? (
                        <Who a={t.holder} />
                      ) : t.status === "open" && t.can.claim ? (
                        <GlassButton size="sm" variant="secondary" disabled={pending} aria-label={`Claim: ${t.title}`} onClick={() => run("claim", t)}>
                          Claim
                        </GlassButton>
                      ) : null}
                    </div>
                    <div className="tk-when">{whenText(t)}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
