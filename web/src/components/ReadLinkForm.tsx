"use client";

import { useActionState } from "react";
import { createReadLinkAction, type FormState } from "@/server/actions";
import { Messages } from "./ActionForm";
import { CopyButton } from "./TokenForm";
import { buttonClass } from "./ui";

export function ReadLinkForm({ team, room, peopleOnly = false }: { team: string; room: string; peopleOnly?: boolean }) {
  const [state, formAction, pending] = useActionState(createReadLinkAction, {} as FormState);
  if (peopleOnly) return null;
  return (
    <div className="space-y-4">
      <form action={formAction} className="space-y-3">
        <input type="hidden" name="team" value={team} />
        <input type="hidden" name="room" value={room} />
        {!state.readLinkUrl ? <Messages state={state} /> : null}
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Working…" : "Create read link"}
        </button>
      </form>
      {state.readLinkUrl ? (
        <div className="space-y-2 rounded-md border border-stone-400 p-4 dark:border-stone-500">
          <p className="text-sm">Copy it now. It is shown only once. Anyone with this link can read this room until you revoke it.</p>
          <p className="break-all rounded bg-stone-200 p-2 font-mono text-sm text-stone-900" data-testid="read-link-url">
            {state.readLinkUrl}
          </p>
          <CopyButton value={state.readLinkUrl} label="Copy link" />
        </div>
      ) : null}
    </div>
  );
}
