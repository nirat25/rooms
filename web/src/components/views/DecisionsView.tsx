"use client";

import "./decisions/decisions.css";
import { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Toast } from "@/ui";
import type { DecisionCard, DecisionsData } from "@/server/view-types";
import { DecisionDetail, type Answered } from "./decisions/DecisionDetail";
import { DecisionList, orderDecisions } from "./decisions/DecisionList";
import { DecisionLog } from "./decisions/DecisionLog";

/**
 * The Decisions view. A list (waiting on you, open questions, decided) and a detail page per decision, kept in the
 * URL as `?view=decisions&d=D-1`. In a people-only room the same slot shows the decision log across rooms.
 */
export function DecisionsView({ data }: { data: DecisionsData | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [toast, setToast] = useState<{ message: string; undo?: () => Promise<void> } | null>(null);
  const groups = useMemo(() => orderDecisions(data ?? { open: [], reopen: [], decided: [] }), [data]);
  const onAnswered = useCallback<Answered>((message, undo) => setToast({ message, undo }), []);

  if (!data) return <p className="dv-empty">No decisions yet.</p>;

  const go = (ref: string | null) => {
    router.push(ref ? `${pathname}?view=decisions&d=${encodeURIComponent(ref)}` : `${pathname}?view=decisions`, { scroll: false });
  };

  const body = (() => {
    if (data.log) return <DecisionLog rows={data.log} />;
    if (groups.all.length === 0) return <p className="dv-empty">No decisions yet.</p>;
    const ref = params.get("d");
    const index = ref ? groups.all.findIndex((d) => d.ref === ref) : -1;
    if (index < 0) return <DecisionList groups={groups} onOpen={(d: DecisionCard) => go(d.ref)} />;
    const d = groups.all[index];
    return (
      <DecisionDetail
        d={d}
        index={index}
        total={groups.all.length}
        prev={groups.all[index - 1]}
        next={groups.all[index + 1]}
        base={{ team: data.team.slug, room: data.room.slug }}
        canAct={data.canAct}
        onBack={() => go(null)}
        onGo={(x) => go(x.ref)}
        onAnswered={onAnswered}
      />
    );
  })();

  return (
    <div className="dv">
      {body}
      <Toast
        open={toast !== null}
        message={toast?.message ?? ""}
        {...(toast?.undo ? { actionLabel: "Undo", onAction: () => void toast.undo!() } : {})}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
