import type { ReactNode } from "react";
import { Section } from "./ui";
import { type ByView, type ItemView, type RoomView } from "@/lib/room-view";

const Who = ({ by }: { by: ByView }) => (
  <span>
    <strong>{by.person}</strong>
    {by.vendor ? <span className="text-muted"> via {by.vendor} on {by.machine}</span> : null}
  </span>
);

/** Text written by people or AIs: always a quoted block, never page structure. */
const Written = ({ children }: { children: ReactNode }) => (
  <blockquote className="mt-1 whitespace-pre-wrap break-words border-l-2 border-stone-400 pl-3 dark:border-stone-500">{children}</blockquote>
);

function Item({ v }: { v: ItemView }) {
  return (
    <li className="border-b border-stone-300 pb-3 dark:border-stone-700" data-item-ref={v.ref}>
      <p>
        <span className="font-mono text-sm">{v.ref}</span> <span className="text-sm text-muted">{v.label}{v.status ? `, ${v.status}` : ""}</span>
      </p>
      {v.title ? (
        <p className="mt-1 break-words">
          <q>{v.title}</q>
        </p>
      ) : null}
      {v.body ? <Written>{v.body}</Written> : null}
      {v.quote ? <Written>{v.quote}</Written> : null}
      {v.options?.length ? (
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {v.options.map((o, i) => (
            <li key={i} className="break-words">
              <q>{o.title}</q>
              {o.chosen ? <span className="text-sm"> (chosen)</span> : null}
              {o.cutReason ? <span className="text-sm"> (cut)</span> : null}: {o.summary}
              {o.cutReason ? <span className="text-muted"> Cut because: {o.cutReason}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {v.agreement?.length ? (
        <p className="mt-1 text-sm">
          Agreement: {v.agreement.map((a) => `${a.person} ${a.stance}${a.note ? ` (${a.note})` : ""}`).join("; ")}
        </p>
      ) : null}
      {v.addressedTo ? <p className="text-sm text-muted">To: {v.addressedTo}</p> : null}
      {v.due ? <p className="text-sm text-muted">Due {v.due}</p> : null}
      {v.result ? <p className="text-sm">Result: {v.result}</p> : null}
      {v.claimedBy ? (
        <p className="text-sm">
          Claimed by <Who by={v.claimedBy} />
        </p>
      ) : null}
      <p className="mt-1 text-sm text-muted">
        By <Who by={v.by} /> · <time dateTime={v.at}>{new Date(v.at).toUTCString()}</time>
      </p>
    </li>
  );
}

function List({ items, empty }: { items: ItemView[]; empty: string }) {
  if (items.length === 0) return <p className="text-muted">{empty}</p>;
  return (
    <ul className="space-y-4">
      {items.map((v) => (
        <Item key={v.id} v={v} />
      ))}
    </ul>
  );
}

/** The room as a page: decisions, tasks by status, other items, timeline. Shared by the member page and the read link. */
export function RoomOverview({ view }: { view: RoomView }) {
  return (
    <>
      <Section title="Open decisions">
        <List items={view.openDecisions} empty="No open decisions." />
        {view.decidedDecisions.length ? (
          <>
            <h3 className="pt-2 font-medium">Decided</h3>
            <List items={view.decidedDecisions} empty="" />
          </>
        ) : null}
      </Section>

      <Section title="Tasks">
        {(["open", "claimed", "done"] as const).map((s) => (
          <div key={s} className="space-y-2">
            <h3 className="font-medium capitalize">{s}</h3>
            <List items={view.tasks[s]} empty="None." />
          </div>
        ))}
      </Section>

      <Section title="Messages, evidence and checks">
        <List items={view.other} empty="None yet." />
      </Section>

      <Section title="Timeline">
        {view.timeline.length === 0 ? (
          <p className="text-muted">Nothing here yet. Connect an AI and post the first item.</p>
        ) : (
          <ol className="space-y-3">
            {view.timeline.map((t) => (
              <li key={t.id} className="border-b border-stone-300 pb-3 dark:border-stone-700">
                <p>
                  <Who by={t.by} /> {t.verb}
                  {t.ref ? <span className="font-mono text-sm"> ({t.ref})</span> : null}
                </p>
                {t.subject ? <Written>{t.subject}</Written> : null}
                <p className="mt-1 text-sm text-muted">
                  <time dateTime={t.at}>{new Date(t.at).toUTCString()}</time>
                </p>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </>
  );
}
