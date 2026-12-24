"use client";

import { recordOutcomeAction } from "@/server/actions";
import { inputClass } from "@/components/ui";
import type { DecisionCard } from "@/server/view-types";
import { StartForm } from "../StartForm";

/** Pick one of the options and say why. Core has the last word; its refusal shows in the form. */
export function RecordOutcome({
  d,
  base,
  onOpenChange,
  onDone,
}: {
  d: DecisionCard;
  base: { team: string; room: string };
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  return (
    <StartForm
      label="Record the outcome"
      action={recordOutcomeAction}
      fields={{ ...base, item: d.id }}
      onOpenChange={onOpenChange}
      onDone={onDone}
    >
      {(field) => (
        <>
          <fieldset className="sf-set">
            <legend>Outcome</legend>
            {d.options.map((o) => {
              const text = (
                <span>
                  <b>{o.title}</b>
                  {o.summary !== o.title ? <small>{o.summary}</small> : null}
                  {o.cut ? <small>Cut: {o.cut.reason}</small> : null}
                </span>
              );
              return o.cut ? (
                <div className="sf-choice" data-cut="" key={o.id}>
                  <i aria-hidden="true" />
                  {text}
                </div>
              ) : (
                <label className="sf-choice" key={o.id}>
                  <input type="radio" className="rc-radio" name="option" value={o.id} {...field("option").a11y} />
                  {text}
                </label>
              );
            })}
            {field("option").error}
          </fieldset>
          <div className="sf-group">
            <label className="sf-field">
              Reason
              <textarea name="reason" className={inputClass} rows={2} maxLength={2000} aria-required="true" {...field("reason").a11y} />
            </label>
            {field("reason").error}
          </div>
        </>
      )}
    </StartForm>
  );
}
