"use client";

import { useRef, useState } from "react";
import { followFocus } from "@/ui/focus";
import { DUR_CLOSE_MS } from "@/ui/motion";
import { newDecisionAction } from "@/server/actions";
import { inputClass } from "@/components/ui";
import { StartForm, type FieldError, type StartResult } from "../StartForm";

type Draft = { title: string; options: string[]; context: string };

// Outside any component: switching to Tasks or Messages unmounts the view, and the words must survive. Keyed by person and room, so they show to nobody else. Memory only.
const drafts = new Map<string, Draft>();

/** What has been typed into a new decision, kept until it is sent or cancelled. */
export function draftStore(key: string) {
  const empty = (): Draft => ({ title: "", options: [], context: "" });
  const read = () => drafts.get(key) ?? empty();
  return {
    read,
    write: (part: Partial<Draft>) => { drafts.set(key, { ...read(), ...part }); },
    clear: () => { drafts.delete(key); },
  };
}

type Drafts = ReturnType<typeof draftStore>;

/** Two option rows to start with; more can be added and the extra ones removed. */
function OptionRows({ field, draft }: { field: FieldError; draft: Drafts }) {
  const [start] = useState(() => draft.read().options);
  const [rows, setRows] = useState(() => Array.from({ length: Math.max(2, start.length) }, (_, i) => i));
  /** Rows folding away: out of the form already, off the page shortly. */
  const [leaving, setLeaving] = useState<number[]>([]);
  const next = useRef(rows.length);
  const set = useRef<HTMLFieldSetElement>(null);
  const focusRow = (i: number) => {
    const from = document.activeElement;
    requestAnimationFrame(() => followFocus(set.current?.querySelectorAll("input")[i], from));
  };
  const { a11y, error } = field("option");
  /** Keeps the rows that are staying, in the order they are shown. */
  const keep = (without?: number) => {
    const inputs = [...(set.current?.querySelectorAll<HTMLInputElement>("input:not(:disabled)") ?? [])];
    draft.write({ options: inputs.filter((_, i) => i !== without).map((i) => i.value) });
  };
  return (
    <fieldset className="sf-set" ref={set} data-numbered="" data-extra={rows.length > 2 || undefined} onChange={() => keep()}>
      <legend>Options</legend>
      {rows.map((key, i) => (
        <div className="rc-reveal sf-opt-row" data-open={!leaving.includes(key)} key={key}>
          <div>
            <div className={key > 1 ? "sf-row rc-arrive" : "sf-row"}>
              <span className="sf-n" aria-hidden="true">
                {i + 1}
              </span>
              <input name="option" className={inputClass} aria-label={`Option ${i + 1}`} maxLength={200} autoComplete="off" defaultValue={start[key]} disabled={leaving.includes(key)} {...a11y} />
              {i >= 2 ? (
                <button
                  type="button"
                  className="rc-btn-quiet sf-remove"
                  aria-label={`Remove option ${i + 1}`}
                  onClick={() => {
                    keep(rows.filter((k) => !leaving.includes(k)).indexOf(key));
                    setLeaving((l) => [...l, key]);
                    focusRow(Math.max(0, i - 1));
                    setTimeout(() => setRows((r) => r.filter((k) => k !== key)), DUR_CLOSE_MS);
                  }}
                >
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ))}
      {error}
      <button
        type="button"
        className="rc-btn-quiet sf-add"
        onClick={() => {
          const key = next.current++;
          setRows((r) => [...r, key]);
          focusRow(rows.length);
        }}
      >
        Add option
      </button>
    </fieldset>
  );
}

export function NewDecision({
  base,
  draft,
  onDone,
  onOpenChange,
}: {
  base: { team: string; room: string };
  draft: Drafts;
  onDone: (r: StartResult) => void;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <StartForm label="New decision" submit="Open decision" action={newDecisionAction} fields={base} onDone={onDone} onOpenChange={onOpenChange} onCancel={draft.clear} back="All decisions">
      {(field) => (
        <>
          <div className="sf-group">
            <label className="sf-field">
              Question
              <input name="title" defaultValue={draft.read().title} onChange={(e) => draft.write({ title: e.target.value })} className={inputClass} maxLength={200} aria-required="true" autoComplete="off" {...field("title").a11y} />
            </label>
            {field("title").error}
          </div>
          <OptionRows field={field} draft={draft} />
          <div className="sf-group">
            <label className="sf-field">
              <span>
                Context <span className="sf-opt">(optional)</span>
              </span>
              <textarea name="context" defaultValue={draft.read().context} onChange={(e) => draft.write({ context: e.target.value })} className={inputClass} rows={3} maxLength={20000} {...field("context").a11y} />
            </label>
            {field("context").error}
          </div>
        </>
      )}
    </StartForm>
  );
}
