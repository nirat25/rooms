"use client";

import "./decisions/decisions.css";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Toast } from "@/ui";
import type { DecisionCard, DecisionsData } from "@/server/view-types";
import { DecisionDetail, type Answered } from "./decisions/DecisionDetail";
import { DecisionList, orderDecisions } from "./decisions/DecisionList";
import { DecisionLog } from "./decisions/DecisionLog";
import { draftStore, NewDecision } from "./decisions/NewDecision";
import { Said } from "./StartForm";

const WIDE = "(min-width: 1100px)";
const subscribeWide = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false);

/**
 * The Decisions view. On a wide screen: an index of decisions beside the selected one as a document. On a narrow
 * screen: the index, then one decision at a time. The choice is kept in the URL as `?view=decisions&d=D-1`.
 * In a people-only room the same slot shows the decision log across rooms as a ledger.
 */
export function DecisionsView({ data }: { data: DecisionsData | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const wide = useWide();
  const [creating, setCreating] = useState(false);
  /** Choosing another decision while writing a new one leaves the form: a new number closes it. */
  const [form, setForm] = useState(0);
  /** "Decision opened." or "Outcome recorded.", said on a line that is already there. */
  const [notice, setNotice] = useState({ text: "", n: 0 });
  const say = (text: string) => setNotice((s) => ({ text, n: s.n + 1 }));
  /** A new decision half written, kept until it is sent or cancelled. */
  const draft = draftStore(data ? `${data.viewer.personId}|${data.team.slug}/${data.room.slug}` : "");
  // The address can name another decision while the form is open (a catch-up link, Back). Show it; the draft is kept.
  const asked = params.get("d");
  const [seen, setSeen] = useState(asked);
  if (seen !== asked) {
    setSeen(asked);
    if (creating) {
      setForm((n) => n + 1);
      setCreating(false);
    }
  }
  const [toast, setToast] = useState<{ message: string; undo?: () => Promise<void> } | null>(null);
  const groups = useMemo(() => orderDecisions(data ?? { open: [], reopen: [], decided: [] }), [data]);
  const onAnswered = useCallback<Answered>((message, undo) => setToast({ message, undo }), []);

  if (!data) return <p className="dv-empty">No decisions yet.</p>;

  const href = (ref: string | null) => (ref ? `${pathname}?view=decisions&d=${encodeURIComponent(ref)}` : `${pathname}?view=decisions`);
  const go = (ref: string | null) => {
    say("");
    router.push(href(ref), { scroll: false });
  };
  // Put the decision being recorded in the address, so it stays in front when decided or when the width changes.
  const onRecording = (ref: string) => {
    say("");
    if (params.get("d") !== ref) window.history.replaceState(null, "", href(ref));
  };
  const onRecorded = () => say("Outcome recorded.");
  const base = { team: data.team.slug, room: data.room.slug };
  // On a narrow screen an open decision has the page to itself, and its top row carries the confirmation.
  const starter = data.canAct && (creating || wide || !groups.all.some((d) => d.ref === params.get("d")));
  const said = notice.text ? <Said key={notice.n} text={notice.text} /> : null;

  const body = (() => {
    // A people-only room shows the log across rooms. A decision of this room opens from it.
    if (data.log && !groups.all.some((d) => d.ref === params.get("d"))) return <DecisionLog rows={data.log} />;
    if (groups.all.length === 0) return <p className="dv-empty">No decisions yet.</p>;
    const ref = params.get("d");
    const index = ref ? groups.all.findIndex((d) => d.ref === ref) : -1;
    // With nothing chosen, a wide screen shows the first decision that waits on you, or the first one.
    const d = groups.all[index] ?? (wide ? groups.all[0] : undefined);
    if (!d) return <DecisionList groups={groups} onOpen={(x: DecisionCard) => go(x.ref)} />;
    // One tree for both widths, so an open form and its text survive a resize.
    return (
      <div className={wide ? "dv-split" : "dv-one"}>
        {wide ? <DecisionList groups={groups} selected={creating ? undefined : d.ref}
            onOpen={(x: DecisionCard) => {
              if (creating) setForm((n) => n + 1);
              setCreating(false);
              go(x.ref);
            }} /> : null}
        <div className={wide ? "dv-doc" : undefined}>
          <DecisionDetail
            d={d}
            base={base}
            canAct={data.canAct}
            viewer={data.viewer}
            focusTitle={!wide}
            nav={wide ? undefined : { index, total: groups.all.length, prev: groups.all[index - 1], next: groups.all[index + 1], onBack: () => go(null), onGo: (x) => go(x.ref) }}
            onAnswered={onAnswered}
            onRecording={onRecording}
            onRecorded={onRecorded}
            said={starter ? null : said}
          />
        </div>
      </div>
    );
  })();

  return (
    <div className="dv" data-creating={creating || undefined}>
      <p role="status" aria-live="polite" className="dv-quiet">
        {notice.text}
      </p>
      {starter ? (
        <div className="dv-new" key={form}>
          <NewDecision
            base={base}
            draft={draft}
            onOpenChange={(open) => {
              setCreating(open);
              if (open) say("");
            }}
            onDone={(r) => {
              draft.clear();
              // The form is done with before the address moves, so it folds away instead of vanishing.
              setCreating(false);
              if (r.ref) go(r.ref);
              say(r.ok ?? "");
            }}
          />
          {said}
        </div>
      ) : null}
      {body}
      {groups.all.length > 0 && !creating ? (
        <p className="dv-export">
          <a className="rc-link" href={`/t/${base.team}/r/${base.room}/decisions.md`} download>
            Download DECISIONS.md
          </a>
        </p>
      ) : null}
      <Toast
        open={toast !== null}
        message={toast?.message ?? ""}
        {...(toast?.undo ? { actionLabel: "Undo", onAction: () => void toast.undo!() } : {})}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
