"use client";

import "./connect.css";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { GlassButton } from "@/ui";
import type { FormState } from "@/server/actions";
import type { ConnectionStatus } from "@/app/t/[team]/connect/status";
import { CONNECT_CHOICES, VENDOR_LABELS, buildMcpConfig } from "@/lib/mcp-config";
import type { Vendor } from "@rooms/core";
import { Explainer } from "./Explainer";

type CreateAction = (prev: FormState, fd: FormData) => Promise<FormState>;
type CheckAction = (team: string, vendor: string, machine: string) => Promise<ConnectionStatus>;

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <GlassButton
      variant="quiet"
      size="sm"
      aria-label={label}
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
    >
      {copied ? "Copied" : "Copy"}
    </GlassButton>
  );
}

export function ConnectFlow({
  team,
  teamName,
  roomSlug,
  createAction,
  checkAction,
}: {
  team: string;
  teamName: string;
  roomSlug: string | null;
  createAction: CreateAction;
  checkAction: CheckAction;
}) {
  const [vendor, setVendor] = useState<Vendor>("claude-code");
  const [state, formAction, pending] = useActionState(createAction, {} as FormState);
  const [connected, setConnected] = useState<ConnectionStatus | null>(null);
  const created = state.token;
  const config = created ? buildMcpConfig(created.vendor as Vendor, created.url, created.value) : null;
  const choice = CONNECT_CHOICES.find((c) => c.vendor === vendor)!;

  // One-time setup check: poll until this token's AI has posted, then stop.
  useEffect(() => {
    if (!created || connected) return;
    let live = true;
    const tick = async () => {
      try {
        const r = await checkAction(team, created.vendor, created.machine);
        if (live && r.connected) setConnected(r);
      } catch {
        /* keep waiting */
      }
    };
    const id = setInterval(tick, 2000);
    void tick();
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [created, connected, team, checkAction]);

  const waiting = created && !connected;
  const ask = roomSlug
    ? `Use Rooms to post a message in the room "${roomSlug}" that says: hello from my AI.`
    : "Use Rooms to list my rooms.";

  return (
    <div className="cn-root" style={{ backgroundImage: "url(/rooms/plates/corridor.jpg)" }}>
      <div className="cn-scroll">
        <article className="cn-sheet" aria-labelledby="cn-title">
          <p className="cn-back">
            <Link href={`/t/${team}`}>Back to {teamName}</Link> <span aria-hidden>·</span> <Link href={`/t/${team}/tokens`}>Your tokens</Link>
          </p>
          <h1 id="cn-title">Connect your AI</h1>
          <p className="cn-lede">Your AI stays on your machine. It reads the rooms you are in and posts back under its own name.</p>

          <Explainer />

          <section className="cn-step" aria-labelledby="cn-s1">
            <h2 id="cn-s1">
              <span className="cn-num">1</span> Pick your AI
            </h2>
            <fieldset className="cn-choices" disabled={!!created}>
              <legend className="cn-sr">Your AI</legend>
              {CONNECT_CHOICES.map((c) => (
                <label key={c.vendor} className="cn-choice">
                  <input type="radio" name="ai" value={c.vendor} checked={vendor === c.vendor} onChange={() => setVendor(c.vendor)} />
                  <span className="cn-choice-name">{c.name}</span>
                  <span className="cn-choice-sub">{c.sub}</span>
                </label>
              ))}
            </fieldset>
          </section>

          <section className="cn-step" aria-labelledby="cn-s2">
            <h2 id="cn-s2">
              <span className="cn-num">2</span> Name this machine
            </h2>
            {created ? (
              <>
                <p className="cn-quiet">
                  {VENDOR_LABELS[created.vendor as Vendor]} on {created.machine}. Copy the token now. It is shown once and cannot be recovered.
                </p>
                <div className="cn-code-row">
                  <code className="cn-code" data-testid="token-value">
                    {created.value}
                  </code>
                  <CopyButton value={created.value} label="Copy token" />
                </div>
              </>
            ) : (
              <form action={formAction} className="cn-form">
                <input type="hidden" name="team" value={team} />
                <input type="hidden" name="vendor" value={vendor} />
                <label htmlFor="cn-machine">Machine name</label>
                <input id="cn-machine" name="machine" required maxLength={100} autoComplete="off" placeholder="Maya's MacBook" className="cn-input" />
                <p className="cn-quiet">It shows next to what this AI posts. One token per AI per machine; it acts as you, in {teamName} only.</p>
                {state.error ? (
                  <p role="alert" className="cn-error">
                    {state.error}
                  </p>
                ) : null}
                <GlassButton type="submit" variant="primary" disabled={pending}>
                  {pending ? "Working" : "Create a token"}
                </GlassButton>
              </form>
            )}
          </section>

          <section className="cn-step" aria-labelledby="cn-s3">
            <h2 id="cn-s3">
              <span className="cn-num">3</span> Add it to {choice.name}
            </h2>
            {config ? (
              <>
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
                  <CopyButton value={config.text} label="Copy setup" />
                </div>
              </>
            ) : (
              <p className="cn-quiet">The setup text for {choice.name} appears here after you create a token.</p>
            )}
          </section>

          <section className="cn-step" aria-labelledby="cn-s4">
            <h2 id="cn-s4">
              <span className="cn-num">4</span> Test the connection
            </h2>
            {connected ? (
              <p className="cn-ok" role="status" data-testid="connected">
                Connected: {connected.who}
              </p>
            ) : waiting ? (
              <div role="status">
                <p>Waiting for your AI. Restart it if it was open, then ask:</p>
                <div className="cn-code-row">
                  <code className="cn-code">{ask}</code>
                  <CopyButton value={ask} label="Copy question" />
                </div>
                {roomSlug ? null : <p className="cn-quiet">You have no room that allows AIs yet. Create one in the hallway for a full test.</p>}
              </div>
            ) : (
              <p className="cn-quiet">This page waits for your AI&apos;s first post, then says Connected.</p>
            )}
          </section>
        </article>
      </div>
    </div>
  );
}
