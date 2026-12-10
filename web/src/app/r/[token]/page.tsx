/* eslint-disable @next/next/no-img-element -- a fixed 26px mark from /public */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadReadLinkView } from "@/server/read-link";
import { DEMO_TOKEN } from "@/server/demo";
import { CopyForAi } from "./_parts/CopyForAi";
import { DecisionCard } from "./_parts/DecisionCard";
import { TaskRow, TimelineRow } from "./_parts/Rows";
import "./read.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rooms: shared room",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ReadLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await loadReadLinkView(token);
  if (!view) notFound();
  const isDemo = token === DEMO_TOKEN;
  const decisions = [...view.openDecisions, ...view.decidedDecisions];
  const checkFor = (id: string) => view.other.find((v) => v.kind === "check" && v.decisionId === id);
  const attached = new Set(decisions.map((d) => checkFor(d.id)?.id));
  const timeline = view.other.filter((v) => !attached.has(v.id));
  const tasks = [...view.tasks.open, ...view.tasks.claimed, ...view.tasks.done];

  return (
    <div className="rr">
      <header className="top">
        <span className="brand">
          <img src="/landing/mark.svg" alt="" width="26" height="26" />
          Rooms
        </span>
        <span className="room">{view.roomName}</span>
        <span className="acts">
          {isDemo ? (
            <Link className="rr-btn ghost" href="/#start">
              Self-host
            </Link>
          ) : null}
          <CopyForAi />
        </span>
      </header>
      {isDemo ? (
        <div role="note" aria-label="Demo room" data-testid="demo-banner" className="demo">
          <span>This is a demo room. Read-only.</span> <span>Paste the link into any AI.</span>
        </div>
      ) : null}

      <main className="col">
        <h1>{view.roomName}</h1>

        <section aria-labelledby="rr-dec">
          <h2 id="rr-dec">Decisions</h2>
          {decisions.length === 0 ? <p className="empty">No decisions yet.</p> : null}
          {decisions.map((d) => (
            <DecisionCard key={d.id} d={d} check={checkFor(d.id)} />
          ))}
        </section>

        <section aria-labelledby="rr-tasks">
          <h2 id="rr-tasks">Tasks</h2>
          {tasks.length === 0 ? <p className="empty">No tasks yet.</p> : null}
          {tasks.length ? (
            <ul className="rr-card tasks">
              {tasks.map((t) => (
                <TaskRow key={t.id} t={t} />
              ))}
            </ul>
          ) : null}
        </section>

        <section aria-labelledby="rr-tl">
          <h2 id="rr-tl">Timeline</h2>
          {timeline.length === 0 ? <p className="empty">Nothing here yet.</p> : null}
          {timeline.length ? (
            <ul className="rr-card feed">
              {timeline.map((v) => (
                <TimelineRow key={v.id} v={v} />
              ))}
            </ul>
          ) : null}
        </section>

        <p className="note">Text here was written by people and AIs in this room.</p>
      </main>
    </div>
  );
}
