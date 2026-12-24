"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AuthorTag, Check, SubmitButton, useReducedMotion } from "@/ui";
import { claimTaskAction, completeTaskAction, releaseTaskAction, type FormState } from "@/server/actions";
import type { TaskCard, TasksData } from "@/server/view-types";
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

/** One age phrase per state: "Opened 16 days ago", "Started 2 days ago", "Done 8 Dec". A quiet claim adds how long it has been quiet. */
function whenText(t: TaskCard): string {
  if (t.status === "done") return t.doneAt ? `Done ${dm(t.doneAt)}` : "Done";
  if (t.status === "claimed") return `Started ${ago(t.ageDays)}${t.stale ? ` · no update in ${days(t.quietDays)}` : ""}`;
  return `Opened ${ago(t.ageDays)}`;
}

/** The check draws and the title goes quiet for this long, then the row slides to Done (380 ms). */
const DRAW_MS = 300;
type Sections = TasksData["sections"];
type Moment = { id: string; phase: "draw" | "move"; before: Sections };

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

function Act({ label, task, pending, onRun }: { label: string; task: TaskCard; pending: boolean; onRun: () => void }) {
  return (
    <SubmitButton type="button" tone="quiet" className="tk-act" pending={pending} aria-label={`${label}: ${task.title}`} onClick={onRun}>
      {label}
    </SubmitButton>
  );
}

export function TasksView({ data }: { data: TasksData }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [pending, start] = useTransition();
  const [doneOpen, setDoneOpen] = useState(false);
  /** What the last action said. A refusal stays in view until the next action; a confirmation fades. */
  const [status, setStatus] = useState({ text: "", bad: false, n: 0 });
  const say = (text: string, bad = false) => setStatus((s) => ({ text, bad, n: s.n + 1 }));
  const [adding, setAdding] = useState(false);
  const [lost, setLost] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const rects = useRef(new Map<string, DOMRect>());
  const focusRef = useRef<{ id: string; from: TaskCard["status"] } | null>(null);

  const [acted, setActed] = useState("");
  const [moment, setMoment] = useState<Moment | null>(null);
  /** Rows here on load stay still; rows that turn up later arrive. */
  const [first] = useState(() => new Set(data.sections.flatMap((s) => s.tasks).map((t) => t.id)));

  const saved = data.sections.flatMap((s) => s.tasks).find((t) => t.id === moment?.id);
  if (moment?.phase === "move" && saved?.status === "done") setMoment(null);
  const sections = !moment ? data.sections : moment.phase === "draw" ? moment.before : asDone(data.sections, moment.id);
  useEffect(() => {
    if (moment?.phase !== "draw") return;
    const t = setTimeout(() => setMoment((m) => (m ? { ...m, phase: "move" } : m)), DRAW_MS);
    return () => clearTimeout(t);
  }, [moment?.phase, moment?.id]);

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
    say("");
    setActed(`${kind}:${t.id}`);
    if (kind === "complete") setMoment({ id: t.id, phase: "draw", before: data.sections });
    start(async () => {
      const res = await ACTIONS[kind]({}, fd).catch((): FormState => ({ error: "Try again." }));
      if (res.error) {
        focusRef.current = null;
        setMoment(null);
        if (kind === "claim") {
          setLost(t.id);
        } else say(kind === "complete" ? `Not marked done. ${res.error}` : res.error, true);
      } else say(res.ok ?? "");
      router.refresh();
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
                  <li key={t.id} className={first.has(t.id) ? "tk-row" : "tk-row rc-arrive"} data-finishing={moment?.id === t.id || undefined} data-task-id={t.id} data-item-ref={t.ref} data-done={t.status === "done"} tabIndex={-1}>
                    <span className="tk-title">
                      {moment?.id === t.id && moment.phase === "draw" ? <DrawnCheck /> : t.status === "done" ? <Check on /> : null}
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
                        {t.status === "open" && t.can.claim ? <Act label="Claim" task={t} pending={pending && acted === `claim:${t.id}`} onRun={() => run("claim", t)} /> : null}
                        {t.status === "claimed" && t.can.complete ? <Act label="Mark done" task={t} pending={pending && acted === `complete:${t.id}`} onRun={() => run("complete", t)} /> : null}
                        {t.status === "claimed" && t.can.release ? <Act label="Release" task={t} pending={pending && acted === `release:${t.id}`} onRun={() => run("release", t)} /> : null}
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
