import type { ItemView } from "@/lib/room-view";
import { By, When } from "./who";

const STANCE: Record<string, string> = { agrees: "Agrees", concern: "Concern", disagrees: "Disagrees" };

/** One decision: question, options with reasons, who agrees, the revisit check. */
export function DecisionCard({ d, check }: { d: ItemView; check?: ItemView }) {
  const decided = d.status === "decided";
  return (
    <article className={`rr-card dec${decided ? " done" : ""}`} data-item-ref={d.ref}>
      <div className="cap">
        {decided ? <span className="pill">Decided</span> : <span className="pill open">Open</span>}
        <When at={d.at} />
      </div>
      <h3>{d.title}</h3>
      <ul className="opts">
        {(d.options ?? []).map((o, i) => (
          <li key={i} className={`${o.chosen ? "chosen" : ""}${o.cutReason ? " cut" : ""}`}>
            <span className={`dot${o.chosen ? " on" : ""}`} aria-hidden="true" />
            <div>
              <span className="strong">
                {o.title}
                {o.chosen ? <span className="tag">Chosen</span> : null}
                {o.cutReason ? <span className="tag">Cut</span> : null}
              </span>
              {o.summary ? <small>{o.summary}</small> : null}
              {o.cutReason ? <small>Cut because: {o.cutReason}</small> : null}
            </div>
          </li>
        ))}
      </ul>
      {d.agreement?.length ? (
        <ul className="stances" aria-label="Stances">
          {d.agreement.map((a, i) => (
            <li key={i} className={`st ${a.stance}`}>
              <span className="strong">{a.person}</span> {STANCE[a.stance] ?? a.stance}
              {a.note ? <small>{a.note}</small> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {check ? (
        <p className="revisit">
          <span className="kd">Revisit</span> {check.body}
          {check.due ? <span className="mut"> Due <When at={check.due} />.</span> : null}
          {check.result ? <span className="mut"> Result: {check.result}.</span> : null}
        </p>
      ) : null}
      <p className="foot">
        <span className="kd">Recorded by</span> <By by={d.by} />
      </p>
    </article>
  );
}
