"use client";

import "./team-menu.css";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { CopyButton, Disc, initialsOf, personTone, SubmitButton } from "@/ui";
import { Messages } from "@/components/ActionForm";
import { SignOutButton } from "@/components/AuthForms";
import { PersonAdmin } from "@/components/PeopleAdmin";
import { VENDOR_LABELS } from "@/lib/mcp-config";
import type { AddPeopleState } from "@/server/actions";

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  owner: boolean;
  ais: { vendor: string; machine: string }[];
}
export interface TeamRoomOption {
  id: string;
  name: string;
}
export interface PendingInvite {
  email: string;
  roomNames: string[];
}

const aiLine = (ais: TeamMember["ais"]): string =>
  ais.length
    ? ais.map((a) => (VENDOR_LABELS as Record<string, string>)[a.vendor] ?? a.vendor).filter((v, i, all) => all.indexOf(v) === i).join(", ")
    : "No AI connected";

/** The team menu: people, one invite field, and links. Everything else is on the Team settings page. */
export function TeamMenu(props: {
  team: { slug: string; name: string };
  meId: string;
  isOwner: boolean;
  siteAdmin: boolean;
  members: TeamMember[];
  teamRooms: TeamRoomOption[];
  pendingInvites: PendingInvite[];
  addAction: (prev: AddPeopleState, fd: FormData) => Promise<AddPeopleState>;
  cancelAction?: (fd: FormData) => void | Promise<void>;
}) {
  const { team, isOwner, members, pendingInvites } = props;
  const [openRow, setOpenRow] = useState<string | null>(null);
  // Addresses whose link is on screen now: they are not listed a second time below.
  const [made, setMade] = useState<string[]>([]);
  const waiting = pendingInvites.filter((p) => !made.includes(p.email.toLowerCase()));
  return (
    <div className="tm">
      <h2 className="tm-title">
        {team.name} <span className="rs-n">{members.length === 1 ? "1 person" : `${members.length} people`}</span>
      </h2>
      <div className="tm-body">
        <ul className="tm-people">
          {members.map((m) => {
            const self = m.id === props.meId;
            const canRemove = !self && isOwner;
            const canReset = props.siteAdmin;
            const open = openRow === m.id;
            return (
              <li key={m.id}>
                <div className="tm-row">
                  <Disc initials={initialsOf(m.name)} tone={personTone(m.id)} />
                  <span className="tm-who">
                    <span className="tm-name" title={m.email}>
                      <span>{m.name}</span>
                      {self ? <span className="rs-you"> (you)</span> : null}
                    </span>
                    <span className="tm-sub">
                      <span className="sr-only">{m.email}</span>
                      {m.owner ? "Owner" : "Member"} · {aiLine(m.ais)}
                    </span>
                  </span>
                  {canRemove || canReset ? (
                    <button type="button" className="tm-more" aria-label={`Options for ${m.name}`} aria-expanded={open} onClick={() => setOpenRow(open ? null : m.id)}>
                      <span aria-hidden="true">···</span>
                    </button>
                  ) : null}
                </div>
                {open ? (
                  <div className="tm-acts">
                    <PersonAdmin team={team.slug} teamName={team.name} personId={m.id} name={m.name} self={self} canRemove={canRemove} canReset={canReset} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        {isOwner ? <InviteForm team={team.slug} rooms={props.teamRooms} action={props.addAction} onMade={setMade} /> : null}
        {isOwner && waiting.length ? (
          <section className="tm-pending">
            <h3>Invited, not joined yet</h3>
            <p className="tm-sub">Lost a link? Add the email again for a new one.</p>
            <ul>
              {waiting.map((p) => (
                <li key={p.email}>
                  <span className="tm-who">
                    <span className="tm-email">{p.email}</span>
                    {p.roomNames.length ? <span className="tm-sub">Rooms: {p.roomNames.join(", ")}</span> : null}
                  </span>
                  <form action={props.cancelAction}>
                    <input type="hidden" name="team" value={team.slug} />
                    <input type="hidden" name="email" value={p.email} />
                    <SubmitButton tone="quiet" aria-label={`Remove invite for ${p.email}`}>
                      Remove
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      <nav className="tm-links" aria-label="Team links">
        <Link className="tm-link" href={`/t/${team.slug}/connect`}>
          Connect your AI
        </Link>
        <Link className="tm-link" href={`/t/${team.slug}/settings`}>
          Team settings
        </Link>
        <Link className="tm-link" href="/help">
          Help
        </Link>
        <SignOutButton className="tm-link" />
      </nav>
    </div>
  );
}

function InviteForm({
  team,
  rooms,
  action,
  onMade,
}: {
  team: string;
  rooms: TeamRoomOption[];
  action: (prev: AddPeopleState, fd: FormData) => Promise<AddPeopleState>;
  onMade: (emails: string[]) => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: AddPeopleState, fd: FormData) => {
    const next = await action(prev, fd);
    if (next.ok) form.current?.reset();
    onMade(next.invites?.map((v) => v.email.toLowerCase()) ?? []);
    return next;
  }, {} as AddPeopleState);
  // The link rows below already say a link was made, so that sentence is for screen readers only.
  const onlyMade = !!state.invites?.length && /^(Link made for|\d+ links? made)/.test(state.ok ?? "");

  // Bring the new link into the menu, starting on a whole row.
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = result.current;
    const body = el?.closest(".tm-body");
    if (!el || !body) return;
    const base = body.getBoundingClientRect().top - body.scrollTop;
    const need = el.getBoundingClientRect().bottom - base - body.clientHeight;
    if (need <= body.scrollTop) return;
    const tops = [...body.querySelectorAll(".tm-people > li, .tm-invite > *")].map((n) => n.getBoundingClientRect().top - base);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    body.scrollTo({ top: tops.find((t) => t >= need) ?? need, behavior: still ? "auto" : "smooth" });
  }, [state.invites]);
  return (
    <form
      ref={form}
      action={formAction}
      className="tm-invite"
      onSubmit={(e) => {
        // Sent by hand: a form action clears the fields even when the invite is refused.
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      <input type="hidden" name="team" value={team} />
      <label className="rs-label" htmlFor="rs-team-email">
        Email (one or more, comma-separated)
      </label>
      <div className="tm-invite-row">
        <input id="rs-team-email" name="email" type="text" required className="rc-input" placeholder="alex@company.com" />
        <SubmitButton pending={pending}>Add to team</SubmitButton>
      </div>
      {rooms.length ? (
        <fieldset className="tm-picks">
          <legend>Also add to rooms</legend>
          {rooms.map((r) => (
            <label key={r.id}>
              <input type="checkbox" className="rc-check" name="roomId" value={r.id} />
              <span>{r.name}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {onlyMade ? (
        <p role="status" className="sr-only">
          {state.ok}
        </p>
      ) : (
        <Messages state={state} />
      )}
      {state.invites?.length ? (
        <div ref={result} className="tm-result">
          <p className="tm-sub">{state.invites.length === 1 ? "The link is" : "Each link is"} shown only once.</p>
          {state.invites.map((v) => (
            <div key={v.email} className="tm-made">
              <span className="tm-who">
                <span className="tm-email">{v.email}</span>
                <code className="tm-url" data-testid="invite-link">
                  {v.url}
                </code>
              </span>
              <CopyButton text={v.url} label="Copy link" />
            </div>
          ))}
        </div>
      ) : null}
    </form>
  );
}
