"use client";

import { useRef, useState } from "react";
import { DUR_CLOSE_MS } from "@/ui/motion";
import { newDecisionAction } from "@/server/actions";
import { inputClass } from "@/components/ui";
import { StartForm, type FieldError, type StartResult } from "../StartForm";

/** Two option rows to start with; more can be added and the extra ones removed. */
function OptionRows({ field }: { field: FieldError }) {
  const [rows, setRows] = useState([0, 1]);
  /** Rows folding away: out of the form already, off the page shortly. */
  const [leaving, setLeaving] = useState<number[]>([]);
  const next = useRef(2);
  const set = useRef<HTMLFieldSetElement>(null);
  const focusRow = (i: number) => requestAnimationFrame(() => set.current?.querySelectorAll("input")[i]?.focus());
  const { a11y, error } = field("option");
  return (
    <fieldset className="sf-set" ref={set} data-numbered="" data-extra={rows.length > 2 || undefined}>
      <legend>Options</legend>
      {rows.map((key, i) => (
        <div className="rc-reveal sf-opt-row" data-open={!leaving.includes(key)} key={key}>
          <div>
            <div className={key > 1 ? "sf-row rc-arrive" : "sf-row"}>
              <span className="sf-n" aria-hidden="true">
                {i + 1}
              </span>
              <input name="option" className={inputClass} aria-label={`Option ${i + 1}`} maxLength={200} autoComplete="off" disabled={leaving.includes(key)} {...a11y} />
              {i >= 2 ? (
                <button
                  type="button"
                  className="rc-btn-quiet sf-remove"
                  aria-label={`Remove option ${i + 1}`}
                  onClick={() => {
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
  onDone,
  onOpenChange,
}: {
  base: { team: string; room: string };
  onDone: (r: StartResult) => void;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <StartForm label="New decision" submit="Open decision" action={newDecisionAction} fields={base} onDone={onDone} onOpenChange={onOpenChange} back="All decisions">
      {(field) => (
        <>
          <div className="sf-group">
            <label className="sf-field">
              Question
              <input name="title" className={inputClass} maxLength={200} aria-required="true" autoComplete="off" {...field("title").a11y} />
            </label>
            {field("title").error}
          </div>
          <OptionRows field={field} />
          <div className="sf-group">
            <label className="sf-field">
              <span>
                Context <span className="sf-opt">(optional)</span>
              </span>
              <textarea name="context" className={inputClass} rows={3} maxLength={20000} {...field("context").a11y} />
            </label>
            {field("context").error}
          </div>
        </>
      )}
    </StartForm>
  );
}
