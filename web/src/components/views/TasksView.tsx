"use client";

import { startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthorTag, Check, SubmitButton, useReducedMotion } from "@/ui";
import { followFocus } from "@/ui/focus";
import { claimTaskAction, completeTaskAction, releaseTaskAction, type FormState } from "@/server/actions";
import type { TaskCard, TasksData } from "@/server/view-types";
import { ARRIVE_EVENT } from "../shell/use-arrival";
import "./tasks/tasks.css";
import { inputClass } from "@/components/ui";
import { newTaskAction } from "@/server/actions";
import { Said, StartForm } from "./StartForm";
import { DrawnCheck } from "./tasks/DrawnCheck";

type Kind = "claim" | "release" | "complete";
const ACTIONS: Record<Kind, (prev: FormState, fd: FormData) => Promise<FormState>> = {
  claim: claimTaskAction,
  release: releaseTaskAction,
  complete: completeTaskAction,
};

const dm = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
const ago = (n: number) => (n === 0 ? "today" : n === 1 ? "yesterday" : `${days(n)} ago`);
/** The Done lane shows its latest few; the rest sit behind "Show all". */
const DONE_SHOWN = 3;

/** One age phrase per state: "Opened 16 days ago", "Started 2 days ago", "Done 8 Dec". A quiet claim says only how long it has been quiet. */
function whenText(t: TaskCard): string {
  if (t.status === "done") return t.doneAt ? `Done ${dm(t.doneAt)}` : "Done";
  if (t.status === "claimed") return t.stale ? `No update in ${days(t.quietDays)}` : `Started ${ago(t.ageDays)}`;
  return `Opened ${ago(t.ageDays)}`;
}

/** The check draws and the title goes quiet for this long, then the row slides to Done (380 ms). */
const DRAW_MS = 300;
type Sections = TasksData["sections"];
type Moment = { id: string; phase: "draw" | "move"; before: Sections };

/** The lanes with a finishing task still where it was, while its check draws. */
function asWas(sections: Sections, before: Sections, id: string): Sections {
  const was = before.flatMap((s) => s.tasks).find((t) => t.id === id);
  if (!was) return sections;
  return sections.map((s) => {
    const at = before.find((b) => b.key === s.key)?.tasks.findIndex((t) => t.id === id) ?? -1;
    const rest = s.tasks.filter((t) => t.id !== id);
    const tasks = at < 0 ? rest : [...rest.slice(0, at), was, ...rest.slice(at)];
    return { ...s, tasks, count: s.count + tasks.length - s.tasks.length };
  });
}

const without = <T,>(map: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(map).filter(([k]) => k !== key));

/** The lanes as they will read once the server has the task as done. */
function asDone(sections: Sections, id: string): Sections {
  const task = sections.flatMap((s) => s.tasks).find((t) => t.id === id);
  if (!task || task.status === "done") return sections;
  const done: TaskCard = { ...task, status: "done", stale: false, doneAt: new Date().toISOString(), can: { ...task.can, complete: false, release: false } };
  return sections.map((s) => {
    const rest = s.tasks.filter((t) => t.id !== id);
    const tasks = s.key === "done" ? [done, ...rest] : rest;
    return { ...s, tasks, count: s.count + tasks.length - s.tasks.length };
  });
}

function Act({ label, kind, task, busy, onRun }: { label: string; kind: Kind; task: TaskCard; busy?: Kind; onRun: () => void }) {
  return (
    <SubmitButton type="button" tone="quiet" className="tk-act" pending={busy === kind} disabled={busy !== undefined && busy !== kind} aria-label={`${label}: ${task.title}`} onClick={onRun}>
      {label}
    </SubmitButton>
  );
}

export function TasksView({ data }: { data: TasksData }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [doneOpen, setDoneOpen] = useState(false);
  /** What the last action said. A refusal stays in view until the next action; a confirmation fades. */
  const [status, setStatus] = useState({ text: "", bad: false, n: 0 });
  const say = (text: string, bad = false) => setStatus((s) => ({ text, bad, n: s.n + 1 }));
  const [adding, setAdding] = useState(false);
  const [lost, setLost] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const rects = useRef(new Map<string, DOMRect>());
  const focusRef = useRef<{ id: string; from: TaskCard["status"] } | null>(null);

  /** What each task is saving. Per task, so one slow save does not swallow a click on another. */
  const [busy, setBusy] = useState<Record<string, Kind>>({});
  /** Tasks being marked done, from the click until the server shows them done. */
  const [moments, setMoments] = useState<Moment[]>([]);
  /** Rows here on load stay still; rows that turn up later arrive. */
  const [first] = useState(() => new Set(data.sections.flatMap((s) => s.tasks).map((t) => t.id)));

  const settled = moments.filter((m) => m.phase === "move" && data.sections.some((s) => s.key === "done" && s.tasks.some((t) => t.id === m.id)));
  if (settled.length) setMoments((all) => all.filter((m) => !settled.some((x) => x.id === m.id)));
  const sections = moments.reduce((now, m) => (m.phase === "draw" ? asWas(now, m.before, m.id) : asDone(now, m.id)), data.sections);

  // A link to an older finished task: open Done so there is a row to land on.
  useEffect(() => {
    const unfold = (e: Event) => {
      const ref = (e as CustomEvent<string>).detail;
      if (data.sections.some((s) => s.folded && s.tasks.slice(DONE_SHOWN).some((t) => t.ref === ref))) setDoneOpen(true);
    };
    window.addEventListener(ARRIVE_EVENT, unfold);
    return () => window.removeEventListener(ARRIVE_EVENT, unfold);
  }, [data.sections]);

  const all = sections.flatMap((s) => s.tasks);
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
      const dx = was.left - r.left;
      const dy = was.top - r.top;
      if (Math.abs(dy) < 2 && Math.abs(dx) < 2) return;
      if (reduced) row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
      else row.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3,1.35,.5,1)" });
    });
    rects.current = next;
    const f = focusRef.current;
    const now = f ? all.find((t) => t.id === f.id) : undefined;
    if (f && (!now || now.status !== f.from)) {
      focusRef.current = null;
      const fid = f.id;
      const row = el.querySelector<HTMLElement>(`[data-task-id="${fid}"]`);
      const target = row?.querySelector<HTMLElement>("button") ?? row ?? el.querySelector<HTMLElement>("[data-fold]");
      followFocus(target);
    }
  });

  function run(kind: Kind, t: TaskCard) {
    if (busy[t.id]) return;
    const fd = new FormData();
    fd.set("team", data.team.slug);
    fd.set("room", data.room.slug);
    fd.set("item", t.id);
    focusRef.current = { id: t.id, from: t.status };
    setLost(null);
    say("");
    setBusy((b) => ({ ...b, [t.id]: kind }));
    const drop = () => setMoments((all) => all.filter((m) => m.id !== t.id));
    if (kind === "complete") {
      setMoments((all) => [...all.filter((m) => m.id !== t.id), { id: t.id, phase: "draw", before: sections }]);
      setTimeout(() => setMoments((all) => all.map((m) => (m.id === t.id ? { ...m, phase: "move" } : m))), DRAW_MS);
    }
    const free = () => setBusy((b) => without(b, t.id));
    startTransition(async () => {
      let answered = true;
      const res = await ACTIONS[kind]({}, fd).catch((): FormState => {
        answered = false;
        return { error: "Could not save. Check your connection and try again." };
      });
      if (res.error) {
        if (focusRef.current?.id === t.id) focusRef.current = null;
        drop();
        free();
        // Only a real conflict means someone else got there; anything else says what happened.
        if (kind === "claim" && res.error.includes("already claimed")) setLost(t.id);
        else say(kind === "complete" ? `Not marked done. ${res.error}` : kind === "claim" ? `Not claimed. ${res.error}` : res.error, true);
      } else if (res.ok) say(res.ok);
      // Offline, a refresh would swap the room for the browser's error page, so only ask a server that answered.
      if (answered) router.refresh();
      // The row stays busy until the new lanes are on screen.
      if (!res.error) startTransition(free);
    });
  }

  return (
    <div className="tk" ref={root} data-ready="">
      <div role="status" aria-live="polite" className={status.bad && status.text ? "tk-msg" : "tk-sr"}>
        {status.text}
      </div>
      {lost ? (
        <p role="alert" className="tk-msg">
          {lostMessage}
        </p>
      ) : null}
      {all.length === 0 && !adding ? <p className="tk-none">No tasks yet.</p> : null}
      <div className="tk-board">
        {sections.map((s) => {
          const shown = s.folded && !doneOpen ? s.tasks.slice(0, DONE_SHOWN) : s.tasks;
          const more = s.folded && s.tasks.length > DONE_SHOWN;
          return (
            <section key={s.key} aria-label={s.title} className="tk-lane" data-lane={s.key}>
              <h3 className="tk-sec">
                {s.title}
                <span className="tk-ct">{s.count}</span>
              </h3>
              {s.key === "unclaimed" && status.text && !status.bad ? <Said key={status.n} text={status.text} /> : null}
              {s.key === "unclaimed" && data.canAct ? (
                <StartForm
                  label="New task"
                  submit="Add task"
                  action={newTaskAction}
                  fields={{ team: data.team.slug, room: data.room.slug }}
                  onOpenChange={(open) => {
                    setAdding(open);
                    if (open) say("");
                  }}
                  onDone={(r) => say(r.ok ?? "")}
                >
                  {(field) => (
                    <>
                      <div className="sf-group">
                        <label className="sf-field">
                          Title
                          <input name="title" className={inputClass} maxLength={200} aria-required="true" autoComplete="off" {...field("title").a11y} />
                        </label>
                        {field("title").error}
                      </div>
                      <label className="sf-field">
                        <span>
                          Details <span className="sf-opt">(optional)</span>
                        </span>
                        <textarea name="body" className={inputClass} rows={3} maxLength={20000} />
                      </label>
                    </>
                  )}
                </StartForm>
              ) : null}
              {s.count === 0 && !(adding && s.key === "unclaimed") ? <p className="tk-none">{s.key === "unclaimed" ? "Nothing open." : s.key === "progress" ? "Nothing in progress." : "Nothing done yet."}</p> : null}
              <ul className="tk-list">
                {shown.map((t) => (
                  <li key={t.id} className={first.has(t.id) ? "tk-row" : "tk-row rc-arrive"} data-finishing={moments.some((m) => m.id === t.id) || undefined} data-task-id={t.id} data-item-ref={t.ref} data-done={t.status === "done"} tabIndex={-1}>
                    <span className="tk-title">
                      {moments.some((m) => m.id === t.id && m.phase === "draw") ? <DrawnCheck /> : t.status === "done" ? <Check on /> : null}
                      {t.title}
                    </span>
                    {t.note ? <span className="tk-note">{t.note}</span> : null}
                    {t.status !== "open" ? (
                      <div className="tk-meta">
                        <AuthorTag who={t.holder ?? t.createdBy} />
                      </div>
                    ) : null}
                    <div className="tk-foot">
                      <span className="tk-when" data-stale={t.stale || undefined}>
                        {whenText(t)}
                      </span>
                      <span className="tk-acts">
                        {t.status === "open" && t.can.claim ? <Act label="Claim" kind="claim" task={t} busy={busy[t.id]} onRun={() => run("claim", t)} /> : null}
                        {t.status === "claimed" && t.can.complete ? <Act label="Mark done" kind="complete" task={t} busy={busy[t.id]} onRun={() => run("complete", t)} /> : null}
                        {t.status === "claimed" && t.can.release ? <Act label="Release" kind="release" task={t} busy={busy[t.id]} onRun={() => run("release", t)} /> : null}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              {more ? (
                <button type="button" className="tk-fold" data-fold="" aria-expanded={doneOpen} onClick={() => setDoneOpen((o) => !o)}>
                  {doneOpen ? "Show fewer" : `Show all ${s.count}`}
                </button>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
