"use client";

import "./shell.css";
import { useActionState, useCallback, useEffect, useOptimistic, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Disc, DiscStack, GlassButton, GlassPopover, GlassSwitcher, Panel, RoomIcon, ROOM_PLATES } from "@/ui";
import { ActionForm, Messages } from "@/components/ActionForm";
import { ReadLinkForm } from "@/components/ReadLinkForm";
import { quietButtonClass, inputClass } from "@/components/ui";
import type { FormState } from "@/server/actions";
import type { RoomShell as RoomShellData, ViewKey } from "@/lib/shell-api";
import { FocusTrap } from "./focus-trap";
import { RoomWebhook } from "./RoomWebhook";
import { RoomsGlyph } from "@/ui/glyphs";
import { ChevronDownGlyph, LockGlyph } from "./glyphs";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;
type FormAction = (fd: FormData) => Promise<void>;

const noopSub = () => () => {};

/** Each view has its own furniture in the room: a decision document with its index, a wide task board, a tall thread docked right. */
const VIEWS: Array<{ key: ViewKey; label: string; width: string; height?: string; placement: "center" | "end" }> = [
  { key: "decisions", label: "Decisions", width: "var(--pw-decisions)", height: "100%", placement: "center" },
  { key: "tasks", label: "Tasks", width: "var(--pw-tasks)", placement: "center" },
  { key: "messages", label: "Messages", width: "var(--pw-messages)", height: "100%", placement: "end" },
];

const parseView = (v: string | null): ViewKey => (v === "tasks" || v === "messages" ? v : "decisions");

export function RoomShell({
  shell,
  views,
  addMemberAction,
  peopleOnlyAction,
  revokeReadLinkAction,
  strip,
}: {
  shell: RoomShellData;
  views: Record<ViewKey, ReactNode>;
  addMemberAction: Action;
  peopleOnlyAction: Action;
  revokeReadLinkAction: FormAction;
  strip?: ReactNode;
}) {
  const params = useSearchParams();
  // The view lives in the URL, which wins when it changes: back, forward, reload, a link.
  const urlView = parseView(params.get("view"));
  const [settled, setViewState] = useState<ViewKey>(urlView);
  const [seenUrlView, setSeenUrlView] = useState<ViewKey>(urlView);
  if (seenUrlView !== urlView) {
    setSeenUrlView(urlView);
    setViewState(urlView);
  }
  // After a reload, Next does not know the earlier history entries: read the URL on popstate too.
  useEffect(() => {
    const on = () => setViewState(parseView(new URL(window.location.href).searchParams.get("view")));
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  const { room, team } = shell;
  const plate = ROOM_PLATES.find((p) => p.src === room.plate);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const peopleAnchor = useRef<HTMLSpanElement>(null);
  const router = useRouter();
  const ready = useSyncExternalStore(noopSub, () => true, () => false);

  // A click shows its view at once and keeps it until the URL has caught up, so with quick clicks the last one wins.
  const [view, showView] = useOptimistic<ViewKey>(settled);
  const [moving, startMove] = useTransition();
  const setView = useCallback(
    (next: string) => {
      // While an earlier click is still on its way, the URL does not yet say where the reader is going.
      const there = !moving && new URL(window.location.href).searchParams.get("view") === next;
      startMove(() => {
        showView(parseView(next));
        if (there) setViewState(parseView(next));
        else router.push(`${window.location.pathname}?view=${next}`, { scroll: false });
      });
    },
    [router, moving, showView],
  );

  const active = VIEWS.find((v) => v.key === view) ?? VIEWS[0];
  const items = VIEWS.map((v) => ({ value: v.key, label: v.label, count: shell.counts[v.key], waitingOnYou: v.key !== "tasks" && shell.waiting[v.key] > 0, hideMarker: v.key === view })); // red dot: someone waits on you. Held tasks show a plain count
  // A people-only room names its panels for what they hold: decisions from every room, and notes.
  const titleFor = (k: ViewKey, label: string) => (room.peopleOnly ? (k === "decisions" ? "Decisions from every room" : k === "messages" ? "Notes" : label) : label);
  // The ledger is a table: it keeps its own width and grows with its rows.
  const ledger = room.peopleOnly && view === "decisions";
  const peopleWord = room.people.length === 1 ? "person" : "people";

  return (
    <main className="rs-root" data-ready={ready || undefined} data-people-only={room.peopleOnly || undefined}>
      <div className="rs-backdrop" style={{ backgroundImage: plate ? `url(${plate.src})` : undefined }} aria-hidden="true" />

      <header className="rs-top">
        <div className="rs-left">
          <h1 className="rs-crumb">
            <span className="rs-crumb-ic">
              {room.peopleOnly ? <LockGlyph size={20} /> : <RoomIcon name={room.icon} size={20} />}
            </span>
            <span className="rs-crumb-t">
              <span className="rs-crumb-team">{team.name}</span>
              <span className="rs-crumb-sl" aria-hidden="true">
                /
              </span>
              <span className="rs-crumb-room">{room.name}</span>
            </span>
            {room.peopleOnly ? <span className="rs-humans-t">Humans only</span> : null}
          </h1>
          <GlassButton variant="quiet" icon="rooms" aria-label="All rooms" className="rs-allrooms" onClick={() => router.push(`/t/${team.slug}`)}>
            All rooms
          </GlassButton>
          <button type="button" className="rs-allrooms-ic" aria-label="All rooms" onClick={() => router.push(`/t/${team.slug}`)}>
            <RoomsGlyph />
          </button>
        </div>
        {strip}
        <span ref={peopleAnchor} className="rs-right">
          <button
            type="button"
            className="rs-people"
            aria-haspopup="dialog"
            aria-expanded={peopleOpen}
            onClick={() => setPeopleOpen((o) => !o)}
          >
            <span aria-hidden="true" className="rs-discs">
              <DiscStack people={room.people.map(toDisc)} size="md" ring="var(--sheet)" />
            </span>
            <span className="rs-pc">
              {room.people.length}
              <span className="rs-pc-w"> {peopleWord}</span>
            </span>
            <span className="sr-only">. Show who is in this room</span>
          </button>
        </span>
      </header>

      <div className="rs-stage">
        <Panel
          viewKey={ledger ? "ledger" : view}
          width={ledger ? "var(--pw-ledger)" : active.width}
          {...(ledger ? { minHeight: "0px" } : active.height ? { height: active.height } : { minHeight: "420px" })}
          placement={active.placement}
          fade={view !== "messages"}
          title={titleFor(active.key, active.label)}
          actions={
            view === "decisions" && !ledger && shell.counts.decisions > 0 ? (
              <a className="rc-link rs-export" href={`/t/${team.slug}/r/${room.slug}/decisions.md`} download>
                Download DECISIONS.md
              </a>
            ) : undefined
          }
        >
          <div className="rs-view" data-view-body={view}>
            {views[view]}
          </div>
        </Panel>
      </div>

      <nav className="rs-bottom" aria-label="Room views">
        <GlassSwitcher items={items} value={view} onChange={setView} aria-label="Room views" />
      </nav>

      <GlassPopover open={peopleOpen} onClose={() => setPeopleOpen(false)} anchorRef={peopleAnchor} placement="bottom" label="People in this room" width={380}>
          <FocusTrap>
            <PeopleSheet
              shell={shell}
              addMemberAction={addMemberAction}
              peopleOnlyAction={peopleOnlyAction}
              revokeReadLinkAction={revokeReadLinkAction}
            />
          </FocusTrap>
      </GlassPopover>
    </main>
  );
}

const toDisc = (p: { id: string; name: string; initials: string; colorIndex: number }) => ({ id: p.id, name: p.name, initials: p.initials, tone: p.colorIndex });

function PeopleSheet({
  shell,
  addMemberAction,
  peopleOnlyAction,
  revokeReadLinkAction,
}: {
  shell: RoomShellData;
  addMemberAction: Action;
  peopleOnlyAction: Action;
  revokeReadLinkAction: FormAction;
}) {
  const { room, team } = shell;
  const [readOpen, setReadOpen] = useState(false);
  return (
    <div className="rs-sheet">
      <h2>
        In this room <span className="rs-n">{room.people.length}</span>
      </h2>
      <ul className="rs-members">
        {room.people.map((p) => (
          <li key={p.id}>
            <Disc id={p.id} name={p.name} initials={p.initials} tone={p.colorIndex} />
            <span className="rs-mt">
              <span className="rs-mn">
                {p.name}
                {p.id === shell.viewer.id ? <span className="rs-you"> (you)</span> : null}
              </span>
              {p.ais.length ? (
                <span className="rs-ais">
                  {p.ais.map((a, i) => (
                    <span key={`${a.vendor}-${i}`} className="rs-ai">
                      {a.machine ? `${a.vendor} on ${a.machine}` : a.vendor}
                    </span>
                  ))}
                </span>
              ) : (
                <span className="rs-ais">
                  No AI connected
                  {p.id === shell.viewer.id ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      <a href={`/t/${team.slug}/connect`}>Connect yours</a>
                    </>
                  ) : null}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>

      {shell.addablePeople.length > 0 ? (
        <ActionForm action={addMemberAction} submitLabel="Add to room" className="rs-form">
          <input type="hidden" name="team" value={team.slug} />
          <input type="hidden" name="room" value={room.slug} />
          <label htmlFor="rs-add-person" className="rs-label">
            Add a team member to this room
          </label>
          <select id="rs-add-person" name="personId" required defaultValue="" className={inputClass}>
            <option value="" disabled>
              Choose a person
            </option>
            {shell.addablePeople.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </ActionForm>
      ) : (
        <p className="rs-quiet">Everyone in the team is in this room.</p>
      )}

      <RoomWebhook team={team.slug} room={room.slug} />

      {room.canManage ? (
        <>
          <PeopleOnlyToggle key={String(room.peopleOnly)} team={team.slug} room={room.slug} value={room.peopleOnly} action={peopleOnlyAction} />
          {room.peopleOnly ? null : (
            <div className="rs-read">
              <button type="button" className="rs-fold" aria-expanded={readOpen} onClick={() => setReadOpen((o) => !o)}>
                <span>Read links</span>
                <ChevronDownGlyph className={readOpen ? "rs-chev up" : "rs-chev"} />
              </button>
              {readOpen ? (
                <div className="rs-read-in">
                  <p className="rs-quiet">A read link lets anyone who has it read this room, signed out, until you revoke it.</p>
                  <ReadLinkForm team={team.slug} room={room.slug} peopleOnly={room.peopleOnly} />
                  {shell.readLinks.length ? (
                    <ul className="rs-links">
                      {shell.readLinks.map((l) => (
                        <li key={l.id}>
                          <span>
                            Created <time dateTime={l.createdAt}>{l.createdAt.slice(0, 10)}</time>
                            {l.revokedAt ? `, revoked ${l.revokedAt.slice(0, 10)}` : ", active"}
                          </span>
                          {l.revokedAt ? null : (
                            <form action={revokeReadLinkAction}>
                              <input type="hidden" name="team" value={team.slug} />
                              <input type="hidden" name="room" value={room.slug} />
                              <input type="hidden" name="linkId" value={l.id} />
                              <button type="submit" className={quietButtonClass} aria-label={`Revoke read link created ${l.createdAt.slice(0, 10)}`}>
                                Revoke
                              </button>
                            </form>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rs-quiet">No read links yet.</p>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

function PeopleOnlyToggle({ team, room, value, action }: { team: string; room: string; value: boolean; action: Action }) {
  const [state, dispatch] = useActionState(action, {} as FormState);
  const [pending, start] = useTransition();
  const [on, setOn] = useState(value);
  const toggle = (next: boolean) => {
    setOn(next);
    const fd = new FormData();
    fd.set("team", team);
    fd.set("room", room);
    fd.set("value", next ? "on" : "off");
    start(async () => {
      dispatch(fd);
    });
  };
  return (
    <div className="rs-toggle">
      <label className="rs-check">
        <input type="checkbox" checked={on} disabled={pending} onChange={(e) => toggle(e.target.checked)} />
        <span>
          <strong>People only (no AI)</strong>
          <span className="rs-quiet">No AI can read or write here. Turning it on cancels read links.</span>
        </span>
      </label>
      <Messages state={state} />
    </div>
  );
}
