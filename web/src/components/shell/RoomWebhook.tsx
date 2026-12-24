"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Messages } from "@/components/ActionForm";
import { buttonClass, inputClass, quietButtonClass } from "@/components/ui";
import { clearWebhookAction, setWebhookAction, testWebhookAction, webhookStatusAction, type WebhookState } from "@/server/webhook-actions";
import { ChevronDownGlyph } from "./glyphs";

/** Where the room posts its decisions. The saved address never comes back to this component. */
export function RoomWebhook({ team, room }: { team: string; room: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<WebhookState | null>(null);
  const [pending, start] = useTransition();

  const run = (action: () => Promise<WebhookState>, done?: () => void) =>
    start(async () => {
      const next = await action();
      setState(next);
      if (!next.error) done?.();
    });

  const toggle = () => {
    setOpen(!open);
    if (!open) run(() => webhookStatusAction(team, room));
  };

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    run(() => setWebhookAction(team, room, data), () => form.reset());
  };

  return (
    <div className="rs-read">
      <button type="button" className="rs-fold" aria-expanded={open} onClick={toggle}>
        <span>Post decisions to your team chat</span>
        <ChevronDownGlyph className={open ? "rs-chev up" : "rs-chev"} />
      </button>
      {open && state ? (
        <div className="rs-read-in">
          <p className="rs-quiet">Slack, Discord, Teams or Google Chat: a line when a decision is made or reopened, and a short daily note.</p>
          {state.hook ? (
            <p className="rs-quiet" data-testid="webhook-saved">
              Posting to {state.hook.host}, address ending {state.hook.last4}
            </p>
          ) : null}
          <form method="post" onSubmit={save} className="rs-form">
            <label htmlFor="rs-webhook-url" className="rs-label">
              {state.hook ? "Replace the webhook address" : "Incoming webhook address"}
            </label>
            <input id="rs-webhook-url" name="url" type="url" required autoComplete="off" spellCheck={false} className={inputClass} />
            <Messages state={state} />
            <button type="submit" disabled={pending} className={buttonClass}>
              Save
            </button>
          </form>
          {state.hook ? (
            <div className="rs-form">
              <button type="button" disabled={pending} className={quietButtonClass} onClick={() => run(() => testWebhookAction(team, room))}>
                Send a test line
              </button>
              <button type="button" disabled={pending} className={quietButtonClass} onClick={() => run(() => clearWebhookAction(team, room))}>
                Remove
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
