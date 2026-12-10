"use client";

import "./decisions/decisions.css";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Toast } from "@/ui";
import type { DecisionCard, DecisionsData } from "@/server/view-types";
import { DecisionDetail, type Answered } from "./decisions/DecisionDetail";
import { DecisionList, orderDecisions } from "./decisions/DecisionList";
import { DecisionLog } from "./decisions/DecisionLog";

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
  const [toast, setToast] = useState<{ message: string; undo?: () => Promise<void> } | null>(null);
  const groups = useMemo(() => orderDecisions(data ?? { open: [], reopen: [], decided: [] }), [data]);
  const onAnswered = useCallback<Answered>((message, undo) => setToast({ message, undo }), []);

  if (!data) return <p className="dv-empty">No decisions yet.</p>;

  const go = (ref: string | null) => {
    router.push(ref ? `${pathname}?view=decisions&d=${encodeURIComponent(ref)}` : `${pathname}?view=decisions`, { scroll: false });
  };
  const base = { team: data.team.slug, room: data.room.slug };

  const body = (() => {
    if (data.log) return <DecisionLog rows={data.log} />;
    if (groups.all.length === 0) return <p className="dv-empty">No decisions yet.</p>;
    const ref = params.get("d");
    const index = ref ? groups.all.findIndex((d) => d.ref === ref) : -1;
    if (wide) {
      // With nothing chosen, the document shows the first decision that waits on you, or the first one.
      const d = groups.all[index >= 0 ? index : 0];
      return (
        <div className="dv-split">
          <DecisionList groups={groups} selected={d.ref} onOpen={(x: DecisionCard) => go(x.ref)} />
          <div className="dv-doc">
            <DecisionDetail d={d} base={base} canAct={data.canAct} viewer={data.viewer} focusTitle={false} onAnswered={onAnswered} />
          </div>
        </div>
      );
    }
    if (index < 0) return <DecisionList groups={groups} onOpen={(d: DecisionCard) => go(d.ref)} />;
    const d = groups.all[index];
    return (
      <DecisionDetail
        d={d}
        base={base}
        canAct={data.canAct}
        viewer={data.viewer}
        focusTitle
        nav={{ index, total: groups.all.length, prev: groups.all[index - 1], next: groups.all[index + 1], onBack: () => go(null), onGo: (x) => go(x.ref) }}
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
