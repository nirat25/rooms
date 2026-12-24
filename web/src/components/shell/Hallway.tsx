"use client";

import "./shell.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { DiscStack, GlassButton, GlassPopover, GlassSearch, GlassSwitcher, PopoverSections, RoomIcon, ROOM_ICON_KEYS, ROOM_ICON_LABELS, ROOM_PLATES, StatusMark, suggestRoomIcons } from "@/ui";
import { Messages } from "@/components/ActionForm";
import { SignOutButton } from "@/components/AuthForms";
import { DeleteAccount } from "@/components/DeleteAccount";
import { ChangePassword, PersonAdmin } from "@/components/PeopleAdmin";
import { AdminLog } from "@/components/AdminLog";
import { TeamData } from "@/components/TeamData";
import { TeamPlan } from "@/components/TeamPlan";
import { CopyButton } from "@/components/TokenForm";
import { Field, buttonClass, inputClass, quietButtonClass } from "@/components/ui";
import type { AddPeopleState, FormState } from "@/server/actions";
import type { Hallway as HallwayData, HallwayRoom } from "@/lib/shell-api";
import { FocusTrap } from "./focus-trap";
import { ListGlyph, PeopleGlyph, RingGlyph, SearchIconGlyph } from "./glyphs";
import { Ring, roomStats, toDisc } from "./Ring";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;
type FormAction = (fd: FormData) => Promise<void>;

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  owner: boolean;
}

export interface TeamRoomOption {
  id: string;
  name: string;
}

export interface PendingInvite {
  email: string;
  roomNames: string[];
}

const NARROW = "(max-width: 639px)";
const subscribeNarrow = (cb: () => void) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

const FLOOR = 12;
const noopSub = () => () => {};
const useHydrated = () => useSyncExternalStore(noopSub, () => true, () => false);

export function Hallway({
  hall,
  isOwner,
  members,
  teamRooms = [],
  pendingInvites = [],
  inviteOnly = false,
  createRoomAction,
  setIdentityAction,
  addTeamMemberAction,
  cancelInviteAction,
  setInviteOnlyAction,
  plan,
}: {
  hall: HallwayData;
  isOwner: boolean;
  members: TeamMember[];
  teamRooms?: TeamRoomOption[];
  pendingInvites?: PendingInvite[];
  inviteOnly?: boolean;
  createRoomAction: Action;
  setIdentityAction: Action;
  addTeamMemberAction: (prev: AddPeopleState, fd: FormData) => Promise<AddPeopleState>;
  cancelInviteAction?: FormAction;
  setInviteOnlyAction?: Action;
  plan?: Omit<Parameters<typeof TeamPlan>[0], "team">;
}) {
  const router = useRouter();
  const ready = useHydrated();
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);
  const [query, setQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [listMode, setListMode] = useState(false);
  const [floor, setFloor] = useState(1);
  const [newOpen, setNewOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [change, setChange] = useState<string | null>(null);
  const newAnchor = useRef<HTMLSpanElement>(null);
  const teamAnchor = useRef<HTMLSpanElement>(null);
  const changeAnchor = useRef<HTMLElement | null>(null);

  const floors = Math.max(1, ...hall.rooms.map((r) => r.floor));
  const q = query.trim().toLowerCase();
  const matches = (r: HallwayRoom) => r.name.toLowerCase().includes(q) || roomStats(r).toLowerCase().includes(q);
  const onFloor = hall.rooms.filter((r) => r.floor === Math.min(floor, floors));
  const visible = q ? hall.rooms.filter(matches) : onFloor;
  const showList = listMode || visible.length > FLOOR;
  const listLabel = showList && !listMode && visible.length > FLOOR ? "List view" : listMode ? "Ring view" : "List view";
  const changing = hall.rooms.find((r) => r.id === change) ?? null;

  const enter = useCallback((r: HallwayRoom) => router.push(`/t/${hall.team.slug}/r/${r.slug}`), [router, hall.team.slug]);
  const onChange = useCallback((r: HallwayRoom, card: HTMLElement) => {
    changeAnchor.current = card;
    setChange((cur) => (cur === r.id ? null : r.id));
  }, []);
  const closeChange = useCallback(() => setChange(null), []);

  const filterField = (
    <div className="hw-searchbox">
    <GlassSearch
      value={query}
      onChange={setQuery}
      placeholder="Filter rooms"
      aria-label="Filter rooms"
      onClear={() => setQuery("")}
      count={q ? `${visible.length} ${visible.length === 1 ? "room" : "rooms"}` : undefined}
      className="hw-search"
    />
    </div>
  );

  return (
    <main className="hw-root" data-ready={ready || undefined} style={{ backgroundImage: "url(/rooms/plates/corridor.jpg)" }}>
      <header className="hw-top">
        <h1 className="hw-title">
          <span className="hw-title-team">{hall.team.name}</span>
          <span className="hw-title-sl" aria-hidden="true">
            /
          </span>
          Hallway
        </h1>
        <div className="hw-tools">
          {narrow ? (
            <button type="button" className="hw-iconbtn" aria-label="Filter rooms" aria-expanded={filterOpen} onClick={() => setFilterOpen((o) => !o)}>
              <SearchIconGlyph />
            </button>
          ) : (
            filterField
          )}
          {narrow ? (
            <button type="button" className="hw-iconbtn" aria-label={listLabel} aria-expanded={showList} onClick={() => setListMode((m) => !m)}>
              {listLabel === "Ring view" ? <RingGlyph /> : <ListGlyph />}
            </button>
          ) : (
            <GlassButton variant="quiet" onClick={() => setListMode((m) => !m)} aria-expanded={showList}>
              {listLabel}
            </GlassButton>
          )}
          <span ref={newAnchor}>
            <GlassButton variant="primary" aria-haspopup="dialog" aria-expanded={newOpen} onClick={() => setNewOpen((o) => !o)}>
              New room
            </GlassButton>
          </span>
          <span ref={teamAnchor}>
            {narrow ? (
              <button type="button" className="hw-iconbtn" aria-label="Team" aria-haspopup="dialog" aria-expanded={teamOpen} onClick={() => setTeamOpen((o) => !o)}>
                <PeopleGlyph />
              </button>
            ) : (
              <GlassButton variant="quiet" aria-haspopup="dialog" aria-expanded={teamOpen} onClick={() => setTeamOpen((o) => !o)}>
                Team
              </GlassButton>
            )}
          </span>
        </div>
        {narrow && filterOpen ? <div className="hw-filter-row">{filterField}</div> : null}
      </header>

      {floors > 1 ? (
        <div className="hw-floors">
          <GlassSwitcher
            aria-label="Floors"
            items={Array.from({ length: floors }, (_, i) => ({ value: String(i + 1), label: `Floor ${i + 1}`, count: hall.rooms.filter((r) => r.floor === i + 1).length }))}
            value={String(Math.min(floor, floors))}
            onChange={(v) => setFloor(Number(v))}
          />
        </div>
      ) : null}

      {hall.rooms.length === 0 ? (
        <div className="hw-empty">
          <h2>No rooms yet</h2>
          <p>A room holds one project: its messages, tasks and decisions. Create the first one.</p>
        </div>
      ) : showList ? (
        <div className="hw-listwrap">
          <ul className="hw-list" aria-label="All rooms">
            {visible.length === 0 ? <li className="hw-none">No matching rooms.</li> : null}
            {visible.map((r) => {
              const plate = ROOM_PLATES.find((p) => p.src === r.plate);
              return (
                <li key={r.id}>
                  <Link href={`/t/${hall.team.slug}/r/${r.slug}`} className="hw-row">
                    <span className="hw-row-ph" style={{ backgroundImage: `url(${r.plate})`, backgroundPosition: plate?.pos, backgroundSize: "cover" }} />
                    <span className="hw-row-ic">
                      <RoomIcon name={r.icon} size={22} />
                    </span>
                    <span className="hw-row-tx">
                      <span className="hw-row-n">
                        {r.name}
                        {r.waitingOnYou > 0 ? <StatusMark kind="words" /> : null}
                        {r.peopleOnly ? <span className="hw-tag">Humans only</span> : null}
                      </span>
                      <span className="hw-row-s">{roomStats(r)}</span>
                      <span className="hw-row-s">{r.latest ? `${r.latest.who}: ${r.latest.text}` : "No messages yet"}</span>
                    </span>
                    <DiscStack people={r.people.map(toDisc)} max={3} size="sm" ring="var(--sheet)" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <Ring
          rooms={visible}
          canManageIdentity={true}
          narrow={narrow}
          onEnter={enter}
          onChange={onChange}
        />
      )}
      {!showList && visible.length === 0 && hall.rooms.length > 0 ? <p className="hw-cap">No matching rooms</p> : null}

      <GlassPopover open={newOpen} onClose={() => setNewOpen(false)} anchorRef={newAnchor} placement="bottom" label="New room" width={340}>
        <FocusTrap>
          <NewRoomForm team={hall.team.slug} action={createRoomAction} onDone={() => setNewOpen(false)} />
        </FocusTrap>
      </GlassPopover>

      <GlassPopover open={teamOpen} onClose={() => setTeamOpen(false)} anchorRef={teamAnchor} placement="bottom" label="Team" width={400}>
        <FocusTrap>
          <div className="rs-team">
           <div className="rs-sheet">
            <h2>
              {hall.team.name} <span className="rs-n">{members.length === 1 ? "1 person" : `${members.length} people`}</span>
            </h2>
            <ul className="rs-members">
              {members.map((m) => (
                <li key={m.id} className="flex-wrap">
                  <span className="rs-mt">
                    <span className="rs-mn">{m.name}</span>
                    <span className="rs-ais">
                      {m.email}
                      {m.owner ? ", owner" : ""}
                    </span>
                  </span>
                  <PersonAdmin
                    team={hall.team.slug}
                    teamName={hall.team.name}
                    personId={m.id}
                    name={m.name}
                    self={m.id === hall.viewer.id}
                    canRemove={m.id === hall.viewer.id ? !m.owner || members.filter((x) => x.owner).length > 1 : isOwner}
                    canReset={!!setInviteOnlyAction}
                  />
                </li>
              ))}
            </ul>
            {isOwner ? (
              <>
                <AddPeopleForm action={addTeamMemberAction}>
                  <input type="hidden" name="team" value={hall.team.slug} />
                  <label htmlFor="rs-team-email" className="rs-label">
                    Email (one or more, comma-separated)
                  </label>
                  <input
                    id="rs-team-email"
                    name="email"
                    type="text"
                    required
                    autoComplete="off"
                    placeholder="alex@company.com, maya@company.com"
                    className={inputClass}
                  />
                  {teamRooms.length > 0 ? (
                    <fieldset className="rs-room-picks">
                      <legend className="rs-label">Also add to rooms</legend>
                      {teamRooms.map((r) => (
                        <label key={r.id} className="rs-room-pick">
                          <input type="checkbox" name="roomId" value={r.id} />
                          <span>{r.name}</span>
                        </label>
                      ))}
                    </fieldset>
                  ) : null}
                </AddPeopleForm>
                {pendingInvites.length > 0 ? (
                  <div className="rs-pending">
                    <p className="rs-label">Invited, not joined yet</p>
                    <p className="rs-quiet">Lost a link? Add the email again for a new one.</p>
                    <ul className="rs-links">
                      {pendingInvites.map((inv) => (
                        <li key={inv.email}>
                          <span className="rs-mt">
                            <span className="rs-mn">{inv.email}</span>
                            {inv.roomNames.length > 0 ? (
                              <span className="rs-quiet">Rooms: {inv.roomNames.join(", ")}</span>
                            ) : null}
                          </span>
                          <span className="rs-pending-actions">
                            {cancelInviteAction ? (
                              <form action={cancelInviteAction}>
                                <input type="hidden" name="team" value={hall.team.slug} />
                                <input type="hidden" name="email" value={inv.email} />
                                <button type="submit" className={quietButtonClass} aria-label={`Remove invite for ${inv.email}`}>
                                  Remove
                                </button>
                              </form>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            ) : null}
            {setInviteOnlyAction ? <InviteOnlyToggle team={hall.team.slug} value={inviteOnly} action={setInviteOnlyAction} /> : null}
            {isOwner ? <AdminLog team={hall.team.slug} /> : null}
            {plan ? <TeamPlan team={hall.team.slug} {...plan} /> : null}
            {isOwner ? <TeamData team={hall.team.slug} teamName={hall.team.name} /> : null}
            <p className="rs-links1">
              <Link href={`/t/${hall.team.slug}/connect`}>Connect your AI</Link> to this team, or manage your <Link href={`/t/${hall.team.slug}/tokens`}>tokens</Link>. <Link href="/help">Help videos</Link>.
            </p>
            <ChangePassword />
            <DeleteAccount />
           </div>
            <div className="rs-signout">
              <SignOutButton />
            </div>
          </div>
        </FocusTrap>
      </GlassPopover>

      {changing ? (
        <GlassPopover open onClose={closeChange} anchorRef={changeAnchor} placement="right" label="Change icon and photo" width={360}>
          <FocusTrap>
            <ChangeLook team={hall.team.slug} room={changing} action={setIdentityAction} />
          </FocusTrap>
        </GlassPopover>
      ) : null}
    </main>
  );
}

function NewRoomForm({ team, action, onDone }: { team: string; action: Action; onDone: () => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await action({}, fd);
      if (r.error) {
        setError(r.error);
        return;
      }
      setError(null);
      onDone();
      router.refresh();
    });
  };
  return (
    <form onSubmit={submit} className="rs-sheet rs-form">
      <input type="hidden" name="team" value={team} />
      <Field label="Room name" name="name" hint="One room per project." />
      <label className="rs-check">
        <input type="checkbox" name="peopleOnly" />
        <span>
          <strong>People only (no AI)</strong>
          <span className="rs-quiet">No AI can read or write in this room.</span>
        </span>
      </label>
      {error ? (
        <p role="alert" className="rs-error">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="hw-submit">
        {pending ? "Working…" : "Create room"}
      </button>
    </form>
  );
}

function ChangeLook({ team, room, action }: { team: string; room: HallwayRoom; action: Action }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = (field: "icon" | "plate", value: string) => {
    const fd = new FormData();
    fd.set("team", team);
    fd.set("room", room.slug);
    fd.set(field, value);
    start(async () => {
      const r = await action({}, fd);
      setError(r.error ?? null);
      router.refresh();
    });
  };
  const suggested = suggestRoomIcons(room.name, room.icon);
  const rest = ROOM_ICON_KEYS.filter((k) => !suggested.includes(k));
  const icon = (k: string) => ({ value: k, label: ROOM_ICON_LABELS[k as keyof typeof ROOM_ICON_LABELS], checked: k === room.icon, icon: <RoomIcon name={k} size={22} /> });
  return (
    <div className="rs-sheet hw-change-sheet" aria-busy={pending}>
      <h2>Photo</h2>
      <div className="hw-photos" role="radiogroup" aria-label="Photo">
        {ROOM_PLATES.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={p.src === room.plate}
            aria-label={p.label}
            title={p.label}
            className="hw-photo"
            style={{ backgroundImage: `url(${p.src})` }}
            onClick={() => save("plate", p.src)}
          />
        ))}
      </div>
      <PopoverSections
        onPick={(_s, v) => save("icon", v)}
        sections={[
          { id: "suggested", heading: "Suggested", layout: "suggest", role: "radiogroup", items: suggested.map(icon) },
          { id: "more", fold: "More icons", layout: "icons", role: "radiogroup", items: rest.map(icon) },
        ]}
      />
      {error ? (
        <p role="alert" className="rs-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The add-people form, plus the invite links it returns. They are shown once: only their trace is kept. */
function AddPeopleForm({ action, children }: { action: (prev: AddPeopleState, fd: FormData) => Promise<AddPeopleState>; children: ReactNode }) {
  const [state, formAction, pending] = useActionState(action, {} as AddPeopleState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} className="rs-form">
      {children}
      <Messages state={state} />
      {state.invites?.length ? (
        <div className="rs-invites">
          <p className="rs-quiet">Copy each link and send it to that person. It is shown only once.</p>
          <ul className="rs-links">
            {state.invites.map((inv) => (
              <li key={inv.url}>
                <span className="rs-mt">
                  <span className="rs-mn">{inv.email}</span>
                  <code className="rs-invite-url" data-testid="invite-link">
                    {inv.url}
                  </code>
                </span>
                <CopyButton value={inv.url} label="Copy link" />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Working…" : "Add to team"}
      </button>
    </form>
  );
}

function InviteOnlyToggle({ team, value, action }: { team: string; value: boolean; action: Action }) {
  const [state, dispatch] = useActionState(action, {} as FormState);
  const [pending, start] = useTransition();
  const [on, setOn] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setOn(value);
  }
  const toggle = (next: boolean) => {
    setOn(next);
    const fd = new FormData();
    fd.set("team", team);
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
          <strong>Invite-only sign-up</strong>
          <span className="rs-quiet">Only invited people can create accounts on this site.</span>
        </span>
      </label>
      <Messages state={state} />
    </div>
  );
}
