"use client";

import { useActionState, useCallback, useTransition } from "react";
import type { FormState } from "@/server/actions";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

/** Runs a room action with plain fields. `state` is a new object after every run. */
export function useAct(action: Action, base: { team: string; room: string }) {
  const [state, formAction, pending] = useActionState(action, {} as FormState);
  const [, start] = useTransition();
  const run = useCallback(
    (fields: Record<string, string>) => {
      const fd = new FormData();
      fd.set("team", base.team);
      fd.set("room", base.room);
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      start(() => formAction(fd));
    },
    [formAction, base.team, base.room],
  );
  return { state, pending, run };
}
