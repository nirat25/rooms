"use client";

import "../shell/shell.css";
import "./connect.css";
import Link from "next/link";
import { Fragment, useActionState, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, CopyButton, Panel, SubmitButton } from "@/ui";
import type { FormState } from "@/server/actions";
import type { BriefResponse, ConnectionStatus } from "@/app/t/[team]/connect/status";
import { CONNECT_APPS, VENDOR_LABELS, buildMcpConfig } from "@/lib/mcp-config";
import { buildAgentRules } from "@/lib/agent-instructions";
import { VENDORS, type Vendor } from "@rooms/core";
import { CONNECT_VIDEO } from "@/lib/help-videos";

export interface RoomChoice {
  slug: string;
  name: string;
}

type FormAction = (prev: FormState, fd: FormData) => Promise<FormState>;

const POLL_MS = 3000;
const POLL_LIMIT_MS = 10 * 60 * 1000;

function RoomSelect({ id, rooms, value, onChange }: { id: string; rooms: RoomChoice[]; value: string; onChange: (v: string) => void }) {
  return (
    <>
      <label htmlFor={id} className="cn-label">
        Room
      </label>
      <select id={id} className="rc-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {rooms.map((r) => (
          <option key={r.slug} value={r.slug}>
            {r.name}
          </option>
        ))}
      </select>
    </>
  );
}

/** Fallback 1: a read link the AI can open as a web page. */
function ReadLinkFallback({ team, rooms, action }: { team: string; rooms: RoomChoice[]; action: FormAction }) {
  const [room, setRoom] = useState(rooms[0]?.slug ?? "");
  const [state, formAction, pending] = useActionState(action, {} as FormState);
  return (
    <div className="cn-fallback">
      <h3>Share a room link</h3>
      <p className="cn-quiet">
        Any AI that can open web pages can read the room from this link. It can only read, and anyone with the link can read the room until you remove
        it.
      </p>
      {state.readLinkUrl ? (
        <div className="cn-code-row">
          <code className="cn-code" data-testid="read-link-url">
            {state.readLinkUrl}
          </code>
          <CopyButton className="cn-copy" text={state.readLinkUrl} aria-label="Copy room link" />
        </div>
      ) : (
        <form action={formAction} className="cn-form">
          <input type="hidden" name="team" value={team} />
          <input type="hidden" name="room" value={room} />
          <RoomSelect id="cn-link-room" rooms={rooms} value={room} onChange={setRoom} />
          {state.error ? (
            <p role="alert" className="cn-error">
              {state.error}
            </p>
          ) : null}
          <SubmitButton tone="quiet" pending={pending}>
            Create room link
          </SubmitButton>
        </form>
      )}
    </div>
  );
}

/** Fallback 2: a text brief to paste into any chat. */
function BriefFallback({ team, rooms, action }: { team: string; rooms: RoomChoice[]; action: (team: string, room: string) => Promise<BriefResponse> }) {
  const [room, setRoom] = useState(rooms[0]?.slug ?? "");
  const [state, setState] = useState<{ copied?: boolean; error?: string }>({});
  const [busy, setBusy] = useState(false);
  return (
    <div className="cn-fallback">
      <h3>Copy the room brief</h3>
      <p className="cn-quiet">Paste the brief into any chat with your AI. Then paste your AI&apos;s answer into the room&apos;s Messages yourself.</p>
      <div className="cn-form">
        <RoomSelect id="cn-brief-room" rooms={rooms} value={room} onChange={(v) => { setRoom(v); setState({}); }} />
        <SubmitButton
          type="button"
          tone="quiet"
          pending={busy}
          onClick={() => {
            setBusy(true);
            void action(team, room)
              .then(async (r) => {
                if (r.text) {
                  await navigator.clipboard.writeText(r.text);
                  setState({ copied: true });
                } else setState({ error: r.error ?? "Could not make the brief." });
              })
              .catch(() => setState({ error: "Could not make the brief." }))
              .finally(() => setBusy(false));
          }}
        >
          Copy room brief
        </SubmitButton>
        {state.copied ? (
          <p role="status" className="cn-ok" data-testid="brief-copied">
            Brief copied.
          </p>
        ) : null}
        {state.error ? (
          <p role="alert" className="cn-error">
            {state.error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Optional Layer 2 playbook to paste into CLAUDE.md, AGENTS.md, .cursorrules, or Project instructions. */
function RulesFold({ teamName, rooms }: { teamName: string; rooms: RoomChoice[] }) {
  const [roomSlug, setRoomSlug] = useState(rooms[0]?.slug ?? "");
  const selected = rooms.find((r) => r.slug === roomSlug);
  const rules = buildAgentRules({
    teamName,
    ...(selected ? { roomSlug: selected.slug, roomName: selected.name } : {}),
  });
  return (
    <details className="rc-disclosure cn-fold" data-testid="rules-fold">
      <summary>Give your AI team rules (optional)</summary>
      <p className="cn-quiet">
        Your AI receives these rules automatically when it connects. Copy them into CLAUDE.md, AGENTS.md, .cursorrules, or Claude and ChatGPT Project
        instructions if you want it to check Rooms proactively in every session.
      </p>
      {rooms.length > 0 ? (
        <div className="cn-form">
          <label htmlFor="cn-rules-room" className="cn-label">
            Room focus
          </label>
          <select id="cn-rules-room" className="rc-input" value={roomSlug} onChange={(e) => setRoomSlug(e.target.value)}>
            <option value="">All rooms in {teamName}</option>
            {rooms.map((r) => (
              <option key={r.slug} value={r.slug}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="cn-code-row">
        <pre className="cn-code" data-testid="agent-rules">
          {rules}
        </pre>
        <CopyButton className="cn-copy" text={rules} aria-label="Copy AI rules" />
      </div>
    </details>
  );
}

/** For developers: a personal key for one AI on one machine, shown once. */
function DeveloperPath({ team, teamName, action }: { team: string; teamName: string; action: FormAction }) {
  const [vendor, setVendor] = useState<Vendor>("claude-code");
  const [state, formAction, pending] = useActionState(action, {} as FormState);
  const created = state.token;
  const config = created ? buildMcpConfig(created.vendor as Vendor, created.url, created.value) : null;
  return (
    <div className="cn-dev">
      <p className="cn-quiet">
        Use this when your app cannot sign in. Make one token for each AI on each machine. It acts as you, in {teamName} only.
      </p>
      {created && config ? (
        <>
          <p className="cn-quiet">
            {VENDOR_LABELS[created.vendor as Vendor]} on {created.machine}. Copy the token now. It is shown once and cannot be recovered.
          </p>
          <div className="cn-code-row">
            <code className="cn-code" data-testid="token-value">
              {created.value}
            </code>
            <CopyButton className="cn-copy" text={created.value} aria-label="Copy token" />
          </div>
          {config.limit ? (
            <p className="cn-limit" role="note">
              {config.limit}
            </p>
          ) : null}
          <p className="cn-quiet">{config.where}</p>
          <div className="cn-code-row">
            <pre className="cn-code" data-testid="config-text">
              {config.text}
            </pre>
            <CopyButton className="cn-copy" text={config.text} aria-label="Copy setup" />
          </div>
        </>
      ) : (
        <form action={formAction} className="cn-form">
          <input type="hidden" name="team" value={team} />
          <label htmlFor="cn-dev-vendor" className="cn-label">
            AI
          </label>
          <select id="cn-dev-vendor" name="vendor" className="rc-input" value={vendor} onChange={(e) => setVendor(e.target.value as Vendor)}>
            {VENDORS.map((v) => (
              <option key={v} value={v}>
                {VENDOR_LABELS[v]}
              </option>
            ))}
          </select>
          <label htmlFor="cn-machine" className="cn-label">
            Machine name
          </label>
          <input id="cn-machine" name="machine" required maxLength={100} autoComplete="off" placeholder="Maya's MacBook" className="rc-input" />
          <p className="cn-quiet">It shows next to what this AI posts.</p>
          {state.error ? (
            <p role="alert" className="cn-error">
              {state.error}
            </p>
          ) : null}
          <SubmitButton pending={pending}>Create a token</SubmitButton>
        </form>
      )}
    </div>
  );
}

export function ConnectFlow({
  team,
  teamName,
  address,
  openedAt,
  rooms,
  createAction,
  readLinkAction,
  checkAction,
  briefAction,
}: {
  team: string;
  teamName: string;
  address: string;
  openedAt: string;
  rooms: RoomChoice[];
  createAction: FormAction;
  readLinkAction: FormAction;
  checkAction: (team: string, since: string) => Promise<ConnectionStatus>;
  briefAction: (team: string, room: string) => Promise<BriefResponse>;
}) {
  const [vendor, setVendor] = useState<Vendor>("claude");
  const [connected, setConnected] = useState<ConnectionStatus | null>(null);
  // Step 3 fades only when the reader picks another app, never on first load.
  const [picked, setPicked] = useState(false);
  const app = CONNECT_APPS.find((c) => c.vendor === vendor)!;
  const steps = app.steps(address);
  const clip = CONNECT_VIDEO;

  // Watch for a new AI of this person in this team: either way of connecting counts. Stop when found or after 10 minutes.
  useEffect(() => {
    if (connected) return;
    let live = true;
    const started = Date.now();
    const tick = async () => {
      if (Date.now() - started > POLL_LIMIT_MS) return clearInterval(id);
      try {
        const r = await checkAction(team, openedAt);
        if (live && r.connected) setConnected(r);
      } catch {
        /* keep waiting */
      }
    };
    const id = setInterval(tick, POLL_MS);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [connected, team, openedAt, checkAction]);

  // Connected: the answer goes to the top, the steps fold away, and focus does not get lost with them.
  const [showSteps, setShowSteps] = useState(false);
  const status = useRef<HTMLElement>(null);
  const stepsBox = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!connected) return;
    const lost = stepsBox.current?.contains(document.activeElement);
    status.current?.scrollIntoView({ block: "nearest" });
    if (lost) more.current?.focus({ preventScroll: true });
  }, [connected]);
  const folded = !!connected && !showSteps;

  return (
    <main className="rs-root cn-root" style={{ backgroundImage: "url(/rooms/plates/corridor.jpg)" }}>
      <header className="rs-top">
        <div className="rs-left">
          <h1 className="rs-crumb">
            <span className="rs-crumb-t">
              <Link href={`/t/${team}`} className="rs-crumb-team rs-crumb-link">
                {teamName}
              </Link>
              <span className="rs-crumb-sl" aria-hidden="true">
                /
              </span>
              <span className="rs-crumb-room">Connect your AI</span>
            </span>
          </h1>
        </div>
      </header>

      <div className="rs-stage">
        <Panel
          viewKey="connect"
          width="var(--pw-connect)"
          height={connected ? undefined : "100%"}
          fade
          title={connected ? "Connect your AI" : "Connect your AI in 3 steps"}
          actions={
            <>
              <Link href="/help" className="rm-act">
                Help videos
              </Link>
              <Link href={`/t/${team}/tokens`} className="rm-act">
                Your connected AIs
              </Link>
            </>
          }
        >
        <article className="cn-sheet" aria-label="Connect your AI">
          {/* The status card keeps its key and its node, so the tick draws as the waiting row becomes the connected AI. */}
          {(() => {
            const how = (
              <div key="steps" ref={stepsBox} className="cn-how" data-again={connected ? true : undefined} hidden={folded}>
          <p className="cn-lede">
            Your AI reads what the room needs and posts back, signed with your name. It sees only the rooms you are in. You can disconnect it at any
            time.
          </p>

          <section className="cn-step" aria-labelledby="cn-s1">
            <h2 id="cn-s1">
              <span className="cn-num">1</span> Copy the address
            </h2>
            <div className="cn-code-row cn-address">
              <code className="cn-code" data-testid="address">
                {address.match(/[^/]*\/*/g)?.map((part, i) => (
                  <Fragment key={i}>
                    {part}
                    <wbr />
                  </Fragment>
                ))}
              </code>
              <CopyButton className="cn-copy" text={address} aria-label="Copy address" />
            </div>
          </section>

          <section className="cn-step" aria-labelledby="cn-s2">
            <h2 id="cn-s2">
              <span className="cn-num">2</span> Pick your app
            </h2>
            <fieldset className="cn-choices">
              <legend className="cn-sr">Your app</legend>
              {CONNECT_APPS.map((c) => (
                <label key={c.vendor} className="cn-choice">
                  <input type="radio" name="ai" value={c.vendor} checked={vendor === c.vendor} onChange={() => {
                      setVendor(c.vendor);
                      setPicked(true);
                    }}
                  />
                  <span className="cn-choice-name">{c.name}</span>
                  <span className="cn-choice-sub">{c.sub}</span>
                </label>
              ))}
            </fieldset>
          </section>

          <section className="cn-step" aria-labelledby="cn-s3">
            <h2 id="cn-s3">
              <span className="cn-num">3</span> Add it to {app.name}
            </h2>
            <div key={vendor} className={picked ? "cn-swap" : undefined}>
            <ol className="cn-steps" data-testid="app-steps">
              {steps.map((s, i) => (
                <li key={i}>
                  <span>{s.text}</span>
                  {s.code ? (
                    <span className="cn-code-row">
                      <pre className="cn-code">{s.code}</pre>
                      <CopyButton className="cn-copy" text={s.code} aria-label={`Copy step ${i + 1}`} />
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
            <p className="cn-limit" role="note">
              {app.limit}
            </p>
            </div>
            {/* Outside the swap: one video for every app, so it stays open when another app is picked. */}
            {clip ? (
              <details className="rc-disclosure cn-watch" key={clip.id}>
                <summary>Watch how ({clip.seconds} s)</summary>
                <video controls muted playsInline preload="none" poster={`/help/${clip.id}.jpg`} src={`/help/${clip.id}.mp4`} aria-label={clip.title} />
              </details>
            ) : null}
          </section>
            </div>
            );
            const check = (
              <section key="status" ref={status} className="cn-status" aria-label="Connection check" data-on={connected ? true : undefined}>
            <span className="cn-mark" aria-hidden="true">
              <Check on={!!connected} size={20} />
            </span>
            {connected ? (
              <div role="status" data-testid="connected" className="cn-arrived">
                <p className="cn-ok">Connected. {connected.who} can now read and post in your rooms.</p>
                <p>Try it: ask your AI &ldquo;What is waiting for me in Rooms?&rdquo;</p>
                <p className="cn-quiet">Want your AI to check Rooms on its own in every session?</p>
                <CopyButton
                  text={buildAgentRules({
                    teamName,
                    ...(rooms[0] ? { roomSlug: rooms[0].slug, roomName: rooms[0].name } : {}),
                  })}
                  aria-label="Copy team rules"
                  label="Copy team rules for your AI"
                />
              </div>
            ) : (
              <p className="cn-waiting" role="status">
                This page watches for your AI and says Connected when it arrives.
              </p>
            )}
          </section>
            );
            if (!connected) return [how, check];
            return [
              check,
              <button key="more" ref={more} type="button" className="rc-btn-quiet cn-more" aria-expanded={showSteps} onClick={() => setShowSteps((v) => !v)}>
                Connect another AI
              </button>,
              how,
            ];
          })()}

          {folded ? null : <RulesFold teamName={teamName} rooms={rooms} />}

          <details className="rc-disclosure cn-fold" data-testid="fallbacks">
            <summary>If your app has no connectors</summary>
            {rooms.length === 0 ? (
              <p className="cn-quiet">You are in no room that allows AIs yet. Create a room in the hallway, then come back.</p>
            ) : (
              <>
                <ReadLinkFallback team={team} rooms={rooms} action={readLinkAction} />
                <BriefFallback team={team} rooms={rooms} action={briefAction} />
              </>
            )}
          </details>

          <details className="rc-disclosure cn-fold" data-testid="dev-fold">
            <summary>For developers</summary>
            <DeveloperPath team={team} teamName={teamName} action={createAction} />
          </details>
        </article>
        </Panel>
      </div>
    </main>
  );
}
