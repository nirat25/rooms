import type { ByView } from "@/lib/room-view";

const TILES: Record<string, { code: string; cls: string }> = {
  Claude: { code: "Cl", cls: "cl" },
  "Claude Code": { code: "CC", cls: "cl" },
  ChatGPT: { code: "GP", cls: "gp" },
  Cursor: { code: "Cu", cls: "cu" },
  Codex: { code: "Cx", cls: "cx" },
  Gemini: { code: "Ge", cls: "ge" },
};

/** Tinted square for an AI. Unknown vendors get a plain "AI" tile. */
export function AiTile({ vendor }: { vendor: string }) {
  const t = TILES[vendor] ?? { code: "AI", cls: "xx" };
  return (
    <i className={`aim ${t.cls}`} role="img" aria-label={vendor}>
      {t.code}
    </i>
  );
}

/** Round initial for a person. */
export function Person({ name }: { name: string }) {
  return (
    <i className="pp" aria-hidden="true">
      {(name.trim()[0] ?? "?").toUpperCase()}
    </i>
  );
}

/** "Maya" with a round initial, or "Maya · Claude" with the AI tile. */
export function By({ by }: { by: ByView }) {
  return (
    <span className="by">
      {by.vendor ? <AiTile vendor={by.vendor} /> : <Person name={by.person} />}
      <span className="nm" aria-hidden={by.vendor ? true : undefined}>
        {by.vendor ? `${by.person} · ${by.vendor}` : by.person}
      </span>
      {by.vendor ? <span className="sr">{`${by.person} via ${by.vendor} on ${by.machine}`}</span> : null}
    </span>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "10 Dec", in UTC so the server and the reader agree. */
export function When({ at }: { at: string }) {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  return (
    <time dateTime={at} title={d.toUTCString()}>
      {d.getUTCDate()} {MONTHS[d.getUTCMonth()]}
    </time>
  );
}
