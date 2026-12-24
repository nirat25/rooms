"use client";

import "./messages/messages.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { fetchMessagesAction } from "./messages/fetch";
import { dayKey, dayLabel, groupByDay, jumpChoices, localMidnight, searchTerms, splitHits, timeLabel } from "./messages/format";
import { postMessageAction } from "@/server/actions";
import type { ItemRef, MessageEntry, MessageFilter, MessagesData } from "@/server/view-types";
import { AuthorTag, DecisionGlyph, Disc, GlassPopover, GlassSearch, PopoverSections, type PopSection } from "@/ui";

type Page = Pick<MessagesData, "entries" | "nextBefore" | "nextAfter" | "total" | "counts">;
type Loaded = { q: string; filter: MessageFilter; jump: string | null };
/**
 * Where to put the scroll, and the change it is for: a list that has come, or older entries above the first one shown.
 * A refresh of the room can land just before that change. It must not use up the place.
 */
type Intent = { how: "bottom" | "top"; list: string } | { how: "keep"; first: string } | null;

const noopSub = () => () => {};
const LIVE: Loaded = { q: "", filter: "all", jump: null };
const keyOf = (l: Loaded) => `${l.q.trim()}|${l.filter}|${l.jump ?? ""}`;
const FILTERS: Array<{ value: MessageFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "people", label: "People" },
  { value: "items", label: "Decisions & tasks" },
  { value: "mentions", label: "Mentions of you" },
];
/**
 * What a reader had on screen, kept for the life of the tab so the view comes back as they left it after a
 * switch to Decisions or Tasks (the view unmounts on a switch). Not persisted across a reload.
 */
type Slot = { q: string; filter: MessageFilter; jump: string | null; anchor: { id: string; offset: number } | null };
const slots = new Map<string, Slot>();
const recall = (roomKey: string): Slot => slots.get(roomKey) ?? { q: "", filter: "all", jump: null, anchor: null };
const remember = (roomKey: string, patch: Partial<Slot>) => void slots.set(roomKey, { ...recall(roomKey), ...patch });
const sortKey = (e: MessageEntry) => `${e.at}|${e.id}`;
const NEAR = 140;

function merge(older: readonly MessageEntry[], newer: readonly MessageEntry[]): MessageEntry[] {
  const byId = new Map<string, MessageEntry>();
  for (const e of [...older, ...newer]) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : 1));
}

/** A newer read of the live list joins what is on screen, so older pages the reader loaded stay. */
function join(p: Page, next: Page): Page {
  const keepsOlder = p.entries.length > 0 && next.entries.length > 0 && sortKey(p.entries[0]) < sortKey(next.entries[0]);
  return { entries: merge(p.entries, next.entries), nextBefore: keepsOlder ? p.nextBefore : next.nextBefore, nextAfter: null, total: next.total, counts: next.counts };
}


/**
 * A day header that is stuck at the top shows only while a message sits under it. When the day's last message has
 * scrolled away, the header goes (the next day's header takes over), so no header ever shows over nothing.
 */
function updateDays(sc: HTMLElement) {
  const head = sc.querySelector<HTMLElement>(".mv-head");
  if (!head) return;
  const edge = head.getBoundingClientRect().bottom;
  for (const sec of sc.querySelectorAll<HTMLElement>(".mv-day")) {
    const h = sec.firstElementChild as HTMLElement | null;
    if (!h) continue;
    const r = sec.getBoundingClientRect();
    h.toggleAttribute("data-empty", r.top < edge && r.bottom - edge < h.offsetHeight + 6);
  }
  settleTop(sc, edge);
}

/** The most of a cut message that may be hidden: about one short message. A longer one stays, under the fade. */
const SLIVER = 64;

/**
 * At the foot, the message that the header cuts through would rest half shown. A sliver steps aside; a long one
 * fades out under the day header. Anywhere else the list is left as it is.
 */
function settleTop(sc: HTMLElement, edge: number) {
  for (const n of sc.querySelectorAll("[data-cut]")) n.removeAttribute("data-cut");
  for (const n of sc.querySelectorAll("[data-over]")) n.removeAttribute("data-over");
  if (sc.scrollTop < 2 || sc.scrollHeight - sc.scrollTop - sc.clientHeight > 2) return;
  const rows = [...sc.querySelectorAll<HTMLElement>("[data-entry]")];
  const cutBy = (line: number) =>
    rows.find((n) => {
      const r = n.getBoundingClientRect();
      return r.top < line - 0.5 && r.bottom > line + 0.5;
    });
  const stuck = [...sc.querySelectorAll<HTMLElement>(".mv-dayh")].find((h) => !h.hasAttribute("data-empty") && Math.abs(h.getBoundingClientRect().top - edge) < 2);
  let line = edge + (stuck?.offsetHeight ?? 0);
  let cut = cutBy(line);
  // It is the last of its day: the label would stand over nothing, so the label goes and the message shows.
  if (cut && stuck && rows[rows.indexOf(cut) + 1]?.closest(".mv-day") !== stuck.parentElement && cut.getBoundingClientRect().bottom - line <= SLIVER) {
    stuck.setAttribute("data-empty", "");
    line = edge;
    cut = cutBy(line);
  }
  if (!cut) return;
  if (cut.getBoundingClientRect().bottom - line <= SLIVER) cut.setAttribute("data-cut", "");
  else stuck?.setAttribute("data-over", "");
}

/** Scrolls to the newest message, which always sits right above the composer. */
function snapToBottom(sc: HTMLElement) {
  sc.scrollTop = sc.scrollHeight;
  updateDays(sc);
}

export function MessagesView({ data }: { data: MessagesData | null }) {
  if (!data) return <p className="rv-empty">This room is not available.</p>;
  return <Feed data={data} />;
}

function Feed({ data }: { data: MessagesData }) {
  const router = useRouter();
  const mounted = useSyncExternalStore(noopSub, () => true, () => false);
  const notes = data.room.peopleOnly;
  const noun = notes ? "notes" : "messages";

  const roomKey = `${data.team.slug}/${data.room.slug}`;
  const [slot] = useState(() => recall(roomKey)); // what the reader left, read once on open
  const [q, setQ] = useState(slot.q);
  const [filter, setFilter] = useState<MessageFilter>(slot.filter);
  const [jump, setJump] = useState<string | null>(slot.jump);
  // The reader's place, applied once when the list they left comes back. Until then the live list stands in for it, and
  // its own scroll place is not remembered: a reader who leaves again before that would lose theirs.
  const pending = useRef<{ key: string; anchor: Slot["anchor"] } | null>(
    slot.anchor ? { key: keyOf({ q: slot.q, filter: slot.filter, jump: slot.jump }), anchor: slot.anchor } : null,
  );
  const [page, setPage] = useState<Page>(data);
  const [loaded, setLoaded] = useState<Loaded>(LIVE);
  const [seenData, setSeenData] = useState(data);
  const [filterOpen, setFilterOpen] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const filterAnchor = useRef<HTMLSpanElement>(null);
  const intent = useRef<Intent>({ how: "bottom", list: keyOf(LIVE) });
  const nearBottom = useRef(true);
  const lastSeen = useRef("");
  const auto = useRef(true);
  const gen = useRef(0);
  const before = useRef({ h: 0, top: 0 });
  const busy = useRef(false);
  const older = useRef<() => void>(() => {});
  const newer = useRef<() => void>(() => {});
  const popId = useId();

  const key = keyOf({ q, filter, jump });
  const isLive = keyOf(loaded) === keyOf(LIVE);
  const active = loaded.q.trim() !== "" || loaded.filter !== "all";

  // Newer entries from the page refresh (the room re-reads every few seconds) join the live list.
  if (data !== seenData) {
    setSeenData(data);
    if (isLive) setPage((p) => join(p, data));
  }

  const boxKey = `${roomKey}|${data.viewer.personId}`;
  const outbox = useSyncExternalStore(watch, () => outboxes.get(boxKey) ?? NONE, () => NONE);
  const listed = new Set(page.entries.map((e) => e.id));
  const waiting = outbox.filter((s) => !(s.itemId && listed.has(s.itemId)));
  const [below, setBelow] = useState(false);

  const scroller = useCallback(() => root.current?.closest<HTMLElement>(".rm-scroll") ?? null, []);

  useEffect(() => remember(roomKey, { q, filter, jump }), [roomKey, q, filter, jump]);

  // The list asked for and the list shown, for a reply that lands after the reader has moved on.
  const view = useRef({ asked: key, shown: keyOf(loaded) });
  useLayoutEffect(() => {
    view.current = { asked: key, shown: keyOf(loaded) };
  }, [key, loaded]);

  // New search, filter or jump: fetch the first page for it.
  useEffect(() => {
    if (pending.current && pending.current.key !== key) pending.current = null; // the reader asked for another list
    if (key === keyOf(loaded)) return;
    gen.current++; // a page request for the old list that is still in flight must not land
    let dead = false;
    const t = setTimeout(
      async () => {
        const r = await fetchMessagesAction(data.team.slug, data.room.slug, { q, filter, ...(jump ? { jump } : {}) });
        if (dead || !r) return;
        gen.current++; // an older/newer page requested for the previous list must not land on this one
        intent.current = { how: jump ? "top" : "bottom", list: key };
        setPage(r);
        setLoaded({ q, filter, jump });
      },
      q.trim() && q.trim() !== loaded.q.trim() ? 180 : 0,
    );
    return () => {
      dead = true;
      clearTimeout(t);
    };
  }, [key, loaded, q, filter, jump, data.team.slug, data.room.slug]);

  const load = useCallback(
    async (dir: "before" | "after", cursor: string) => {
      if (busy.current) return;
      busy.current = true;
      const g = gen.current;
      const sc = scroller();
      before.current = { h: sc?.scrollHeight ?? 0, top: sc?.scrollTop ?? 0 };
      try {
        const r = await fetchMessagesAction(data.team.slug, data.room.slug, {
          q: loaded.q,
          filter: loaded.filter,
          [dir]: cursor,
        });
        if (!r || g !== gen.current) return;
        if (dir === "before" && r.entries.length) intent.current = { how: "keep", first: cursor };
        setPage((p) =>
          dir === "before"
            ? { ...p, entries: merge(r.entries, p.entries), nextBefore: r.nextBefore, total: r.total, counts: r.counts }
            : { ...p, entries: merge(p.entries, r.entries), nextAfter: r.nextAfter, total: r.total, counts: r.counts },
        );
      } finally {
        busy.current = false;
      }
    },
    [data.team.slug, data.room.slug, loaded.q, loaded.filter, scroller],
  );
  // A layout effect, declared before the scroll placement below: setting scrollTop fires a scroll event,
  // and the handler must already see this list's cursors and mode, not the previous list's.
  useLayoutEffect(() => {
    // After a date jump, older pages load only on request, so the reader stays where they jumped to.
    auto.current = !loaded.jump;
    older.current = () => page.nextBefore && void load("before", page.nextBefore);
    newer.current = () => page.nextAfter && void load("after", page.nextAfter);
  }, [load, page.nextBefore, page.nextAfter, loaded.jump]);

  // Place the scroll after the list changes: bottom on open, keep position when older entries arrive.
  useLayoutEffect(() => {
    const sc = scroller();
    if (!sc || !mounted) return;
    const want = intent.current;
    const come = want && (want.how === "keep" ? page.nextBefore !== want.first : want.list === keyOf(loaded));
    let how = come ? want.how : "none";
    if (come) intent.current = null;
    const back = pending.current;
    if (back && (how === "bottom" || how === "top") && back.key === keyOf(loaded)) {
      pending.current = null;
      const row = [...sc.querySelectorAll<HTMLElement>("[data-entry]")].find((n) => n.dataset.entry === back.anchor!.id);
      if (row) {
        sc.scrollTop += row.getBoundingClientRect().top - sc.getBoundingClientRect().top - back.anchor!.offset;
        how = "none";
        nearBottom.current = sc.scrollHeight - sc.scrollTop - sc.clientHeight < NEAR;
      }
    }
    const lastId = page.entries[page.entries.length - 1]?.id ?? "";
    const grew = lastId !== lastSeen.current;
    lastSeen.current = lastId;
    // A newer entry (the room re-reads every few seconds) keeps a reader at the bottom where they were.
    if (how === "bottom" || (how === "none" && grew && nearBottom.current)) snapToBottom(sc);
    else if (how === "none" && grew && !loaded.jump && lastId) requestAnimationFrame(() => setBelow(!nearBottom.current));
    if (how === "top") sc.scrollTop = 0;
    else if (how === "keep") sc.scrollTop = before.current.top + (sc.scrollHeight - before.current.h);
    updateDays(sc);
    if (how === "bottom") {
      // Fonts and the panel's own size settle after the first paint: place the bottom again, only if the reader has not moved.
      const again = () => {
        if (!sc.isConnected || !nearBottom.current) return;
        snapToBottom(sc);
      };
      requestAnimationFrame(() => requestAnimationFrame(again));
      void document.fonts?.ready.then(again);
    }
    // A tall screen with few lines cannot scroll: fetch the older page so the user can reach it.
    if (sc.scrollHeight <= sc.clientHeight + 4 && page.nextBefore && !busy.current && !loaded.jump) {
      // Use this render's cursor: the older.current ref still points at the previous list until the next passive effect.
      void load("before", page.nextBefore);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when the list changes, not when load's identity does
  }, [page, mounted, scroller]);

  useEffect(() => {
    const sc = scroller();
    if (!sc) return;
    let calm = 0;
    const on = () => {
      // The view has gone and another one is in this scroll area: its scrolling is not this reader's place.
      if (!root.current) return;
      // The fade under the day header shows only while the reader scrolls, so the list never rests on a faded line.
      root.current.setAttribute("data-scrolling", "");
      window.clearTimeout(calm);
      calm = window.setTimeout(() => root.current?.removeAttribute("data-scrolling"), 220);
      updateDays(sc);
      nearBottom.current = sc.scrollHeight - sc.scrollTop - sc.clientHeight < NEAR;
      if (nearBottom.current) {
        setBelow(false);
        if (!pending.current) remember(roomKey, { anchor: null });
      } else if (!pending.current) {
        const top = sc.getBoundingClientRect().top;
        const row = [...sc.querySelectorAll<HTMLElement>("[data-entry]")].find((n) => n.getBoundingClientRect().bottom > top + 1);
        if (row?.dataset.entry) remember(roomKey, { anchor: { id: row.dataset.entry, offset: row.getBoundingClientRect().top - top } });
      }
      if (sc.scrollTop < NEAR && auto.current) older.current();
      if (nearBottom.current) newer.current();
    };
    sc.addEventListener("scroll", on, { passive: true });
    return () => {
      window.clearTimeout(calm);
      sc.removeEventListener("scroll", on);
    };
  }, [scroller, roomKey]);

  // A failed line or a longer draft changes the height: a reader at the foot stays there, so nothing hides behind the field.
  useEffect(() => {
    const sc = scroller();
    if (!sc || !mounted) return;
    const watcher = new ResizeObserver(() => {
      if (!nearBottom.current) return;
      snapToBottom(sc);
    });
    for (const n of root.current?.querySelectorAll(".mv-feed, .mv-composer") ?? []) watcher.observe(n);
    return () => watcher.disconnect();
  }, [scroller, mounted]);

  const reset = () => {
    setBelow(false);
    setQ("");
    setFilter("all");
    setJump(null);
  };

  // Forget a send once its real entry is in the list, or once the live list holds something newer: then the
  // entry is on an older page, and its line would otherwise stay at the foot.
  useEffect(() => {
    const listed = new Set(page.entries.map((e) => e.id));
    const newest = isLive ? page.entries.at(-1)?.at : undefined;
    const done = (s: Sending) =>
      (s.itemId !== undefined && listed.has(s.itemId)) || (newest !== undefined && s.storedAt !== undefined && newest > s.storedAt);
    if (outbox.some(done)) setOutbox(boxKey, (l) => l.filter((s) => !done(s)));
  }, [outbox, page, isLive, boxKey]);

  // A line the server already had when this view opened is the list's to show.
  useLayoutEffect(() => {
    setOutbox(boxKey, (l) => l.filter((s) => s.status !== "sent"));
  }, [boxKey]);

  // A line of your own rises at the foot of the list: go to it.
  const mine = useRef(false);
  useLayoutEffect(() => {
    const sc = scroller();
    if (!sc || !mine.current) return;
    mine.current = false;
    snapToBottom(sc);
  }, [outbox, scroller]);

  const deliver = async (item: Sending) => {
    const set = (patch: Partial<Sending>) => setOutbox(boxKey, (l) => l.map((s) => (s.id === item.id ? { ...s, ...patch } : s)));
    const fd = new FormData();
    fd.set("team", data.team.slug);
    fd.set("room", data.room.slug);
    fd.set("body", item.text);
    fd.set("key", item.key);
    try {
      const r = await postMessageAction({}, fd);
      if (r.error) return set({ status: "failed", error: r.error, lost: false });
      set({ status: "sent", itemId: r.id, storedAt: r.at });
    } catch {
      return set({ status: "failed", lost: true });
    }
    const fresh = await fetchMessagesAction(data.team.slug, data.room.slug, {}).catch(() => null);
    // A search, filter or date the reader has opened since stays on screen.
    if (fresh && view.current.asked === keyOf(LIVE)) {
      if (nearBottom.current) intent.current = { how: "bottom", list: keyOf(LIVE) };
      if (view.current.shown === keyOf(LIVE)) setPage((p) => join(p, fresh));
      else {
        gen.current++;
        setPage(fresh);
        setLoaded(LIVE);
      }
    }
    router.refresh();
  };

  const send = (text: string) => {
    const item: Sending = {
      id: `sending:${++sent}`,
      key: newKey(),
      text,
      at: new Date().toISOString(),
      status: "sending",
    };
    reset();
    mine.current = true;
    nearBottom.current = true;
    setOutbox(boxKey, (l) => [...l, item]);
    void deliver(item);
  };

  const retry = (item: Sending) => {
    setOutbox(boxKey, (l) => l.map((s) => (s.id === item.id ? { ...s, status: "sending", error: undefined, lost: false } : s)));
    void deliver(item);
  };

  // "Edit" on a failed line hands its text back to the field.
  const [draft, setDraft] = useState<{ text: string; n: number }>({ text: "", n: 0 });
  const edit = (item: Sending) => {
    setDraft((d) => ({ text: item.text, n: d.n + 1 }));
    setOutbox(boxKey, (l) => l.filter((s) => s.id !== item.id));
  };

  const terms = searchTerms(loaded.q);
  const author: MessageEntry["author"] = {
    personId: data.viewer.personId,
    name: data.viewer.name,
    text: data.viewer.name,
    initials: data.viewer.initials,
    colorIndex: data.viewer.colorIndex,
  };
  // A line that is still waiting is not a search or filter result (sending clears both).
  const pendingRows: MessageEntry[] = (q.trim() || filter !== "all" ? [] : waiting).map((w) => ({
    id: w.id,
    type: "message",
    at: w.at,
    author,
    body: [{ t: "text", text: w.text }],
    mentionsYou: false,
    items: [],
  }));
  const days = groupByDay([...page.entries, ...pendingRows]);
  const newer_ = below ? (
    <button
      type="button"
      className="rc-btn-quiet mv-below"
      onClick={() => {
        const sc = scroller();
        if (sc) snapToBottom(sc);
        setBelow(false);
      }}
    >
      New {noun}
    </button>
  ) : null;
  const choices = jumpChoices();
  const popover: PopSection[] = [
    {
      id: "show",
      heading: "Show",
      role: "radiogroup",
      items: FILTERS.map((f) => ({ value: f.value, label: f.label, count: page.counts[f.value], checked: f.value === filter })),
    },
    { id: "jump", heading: "Jump to", layout: "grid2", items: choices },
  ];
  const tokens = [
    ...(filter !== "all" ? [{ id: "filter", label: FILTERS.find((f) => f.value === filter)?.label ?? filter }] : []),
    ...(jump ? [{ id: "jump", label: `From ${dayLabel(dayKey(jump))}` }] : []),
  ];

  return (
    <div className="mv" ref={root} data-people-only={notes || undefined}>
      <div className="mv-head">
        <GlassSearch
          value={q}
          onChange={setQ}
          placeholder={`Search ${noun}`}
          aria-label={`Search ${noun}`}
          tokens={tokens}
          onRemoveToken={(id) => (id === "filter" ? setFilter("all") : setJump(null))}
          count={active ? `${page.total} found` : undefined}
          filter={{ expanded: filterOpen, onToggle: () => setFilterOpen((o) => !o), controls: popId }}
          filterAnchorRef={filterAnchor}
          className="mv-search"
        />
        <GlassPopover open={filterOpen} onClose={() => setFilterOpen(false)} anchorRef={filterAnchor} label="Filter and jump" width={320} id={popId}>
          <PopoverSections
            sections={popover}
            onPick={(sec, value) => {
              if (sec === "show") setFilter(value as MessageFilter);
              else setJump(value);
              setFilterOpen(false);
            }}
          />
          <div className="lg-pop-sec mv-date">
            <label>
              <span>Pick a date</span>
              <input
                type="date"
                aria-label="Jump to a date"
                onChange={(e) => {
                  if (!e.target.value) return;
                  setJump(localMidnight(e.target.value));
                  setFilterOpen(false);
                }}
              />
            </label>
          </div>
        </GlassPopover>
      </div>

      <div className="mv-feed" role="log" aria-live="off" aria-label={notes ? "Notes" : "Messages"} aria-busy={key !== keyOf(loaded)}>
        {!mounted ? null : (
          <>
            {page.nextBefore ? (
              <button type="button" className="mv-more" onClick={() => older.current()}>
                Show earlier {noun}
              </button>
            ) : null}
            {days.length === 0 ? (
              <p className="mv-none">
                {active ? `No ${noun} match “${loaded.q.trim() || FILTERS.find((f) => f.value === loaded.filter)?.label}”.` : `No ${noun} yet. ${notes ? "Write the first one." : "Connect an AI and post the first one."}`}{" "}
                {active || loaded.jump ? (
                  <button type="button" className="mv-link" onClick={reset}>
                    Show everything
                  </button>
                ) : null}
              </p>
            ) : null}
            {days.map((d) => (
              <section key={d.key} className="mv-day" aria-label={dayLabel(d.key)}>
                <h3 className="mv-dayh">{dayLabel(d.key)}</h3>
                <Rows entries={d.entries} terms={terms} waiting={waiting} onRetry={retry} onEdit={edit} />
              </section>
            ))}
            {page.nextAfter || loaded.jump ? (
              <button type="button" className="mv-more" onClick={reset}>
                Back to the latest
              </button>
            ) : null}
          </>
        )}
      </div>

      <Composer data={data} notes={notes} onSend={send} draft={draft} below={newer_} />
    </div>
  );
}

/**
 * Messages on their way. Kept outside the component, so switching views while one is sending, or after it failed,
 * does not lose the text.
 */
interface Sending {
  id: string;
  /** Names this send to the server, so trying it again cannot post it twice. */
  key: string;
  text: string;
  at: string;
  status: "sending" | "sent" | "failed";
  /** The server's words when it refused. */
  error?: string;
  /** No answer came, so the message may or may not be stored. */
  lost?: boolean;
  /** The stored item and its time on the server, once it has answered. */
  itemId?: string;
  storedAt?: string;
}

const NONE: readonly Sending[] = [];
const outboxes = new Map<string, readonly Sending[]>();
const watchers = new Set<() => void>();
let sent = 0;
// Not randomUUID: that needs a secure page, and a self-hosted room may be plain http.
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

function setOutbox(key: string, next: (list: readonly Sending[]) => readonly Sending[]) {
  outboxes.set(key, next(outboxes.get(key) ?? NONE));
  watchers.forEach((f) => f());
}
const watch = (f: () => void) => {
  watchers.add(f);
  return () => void watchers.delete(f);
};

function Hl({ text, terms }: { text: string; terms: readonly string[] }) {
  const parts = splitHits(text, terms);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p ? <span key={i}>{p}</span> : null))}
    </>
  );
}

const viewOf = (k: ItemRef["kind"]) => (k === "task" ? "tasks" : "decisions");

function TaskGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="2.5" width="11" height="11" rx="3" />
      <path d="m5.5 8.2 1.8 1.8 3.2-3.6" />
    </svg>
  );
}

function ItemChip({ item }: { item: ItemRef }) {
  const label = item.kind === "task" ? "task" : "decision";
  return (
    <Link href={`?view=${viewOf(item.kind)}`} scroll={false} className="mv-chip" aria-label={`Open ${label}: ${item.title}`}>
      {item.kind === "task" ? <TaskGlyph /> : <DecisionGlyph />}
      <span>
        <Hl text={item.title} terms={[]} />
      </span>
    </Link>
  );
}

const linkable = (items: readonly ItemRef[]) => items.filter((i) => i.kind === "decision" || i.kind === "task");

function Rows({
  entries,
  terms,
  waiting,
  onRetry,
  onEdit,
}: {
  entries: readonly MessageEntry[];
  terms: readonly string[];
  waiting: readonly Sending[];
  onRetry: (item: Sending) => void;
  onEdit: (item: Sending) => void;
}) {
  // A link shows once per run of related lines.
  const ids = entries.map((e) => linkable(e.items).map((i) => i.id).join(","));
  return (
    <>
      {entries.map((e, n) => {
        const items = linkable(e.items);
        const showItems = e.type === "system" ? items : ids[n] && ids[n] !== ids[n - 1] ? items : [];
        const text = e.body.map((p) => p.text).join("");
        if (e.type === "system") {
          return (
            <div key={e.id} className="mv-row mv-sys" data-entry={e.id}>
              <span className="mv-sg" aria-hidden="true" />
              <div className="mv-rb">
                <div className="mv-top">
                  <span className="mv-sx">
                    <Hl text={text} terms={terms} />
                    {showItems.map((i) => (
                      <ItemChip key={i.id} item={i} />
                    ))}
                  </span>
                  <time dateTime={e.at}>{timeLabel(e.at)}</time>
                </div>
              </div>
            </div>
          );
        }
        const a = e.author!;
        const w = waiting.find((x) => x.id === e.id);
        return (
          <article key={e.id} className={w ? "mv-row mv-out" : "mv-row"} data-entry={e.id} data-ai={a.ai ? "" : undefined} data-state={w?.status}>
            <span className="mv-av">
              <Disc id={a.personId} name={a.name} initials={a.initials} tone={a.colorIndex} size="sm" />
            </span>
            <div className="mv-rb">
              <div className="mv-top">
                <span className="mv-name">
                  <AuthorTag who={a} avatar={false} />
                  {e.to ? (
                    <span className="mv-to">
                      to <Hl text={e.to} terms={terms} />
                    </span>
                  ) : null}
                </span>
                {w && w.status !== "sent" ? (
                  <span className="mv-state">{w.status === "failed" ? (w.lost ? "No reply" : "Not sent") : "Sending"}</span>
                ) : (
                  <time dateTime={e.at}>{timeLabel(e.at)}</time>
                )}
              </div>
              {e.parent ? (
                <p className="mv-rp">
                  <span aria-hidden="true">↳ </span>
                  {e.parent.kind === "decision" || e.parent.kind === "task" ? (
                    <Link href={`?view=${viewOf(e.parent.kind)}`} scroll={false} aria-label={`Open ${e.parent.kind}: ${e.parent.author ?? "Someone"}: ${e.parent.excerpt}`}>
                      <span>{e.parent.author ?? "Someone"}: </span>
                      <Hl text={e.parent.excerpt} terms={terms} />
                    </Link>
                  ) : (
                    <>
                      <span>{e.parent.author ?? "Someone"}: </span>
                      <Hl text={e.parent.excerpt} terms={terms} />
                    </>
                  )}
                </p>
              ) : null}
              <p className="mv-body">
                {e.body.map((p, i) =>
                  p.t === "mention" ? (
                    <span key={i} className="mv-at">
                      <Hl text={p.text} terms={terms} />
                    </span>
                  ) : (
                    <Hl key={i} text={p.text} terms={terms} />
                  ),
                )}
              </p>
              {w?.status === "failed" ? (
                <div className="mv-fail">
                  <p role="alert">
                    {w.lost ? "No reply from the server. Try again: it will not post twice." : `Not sent. ${w.error} Your text is kept here.`}
                  </p>
                  <button type="button" className="rc-btn-quiet" onClick={() => onRetry(w)}>
                    Try again
                  </button>
                  <button type="button" className="rc-btn-quiet" onClick={() => onEdit(w)}>
                    Edit
                  </button>
                </div>
              ) : null}
              {showItems.length ? (
                <div className="mv-chips">
                  {showItems.map((i) => (
                    <ItemChip key={i.id} item={i} />
                  ))}
                </div>
              ) : null}
            </div>
          </article>
        );
      })}
    </>
  );
}

function Composer({
  data,
  notes,
  onSend,
  draft,
  below,
}: {
  data: MessagesData;
  notes: boolean;
  onSend: (text: string) => void;
  draft: { text: string; n: number };
  below: ReactNode;
}) {
  const [body, setBody] = useState("");
  const [hint, setHint] = useState(false);
  const [taken, setTaken] = useState(draft.n);
  const field = useRef<HTMLTextAreaElement>(null);
  const label = notes ? "Write a note" : "Write to the room";
  const placeholder = notes ? "Write a note. This room is for people only." : "Write to the room";

  // A failed line handed back for editing joins whatever is already typed.
  if (draft.n !== taken) {
    setTaken(draft.n);
    setBody((b) => (b.trim() ? `${b}\n${draft.text}` : draft.text));
  }
  // The field grows with its text, up to six lines or so.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "";
    if (body) el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [body]);
  useEffect(() => {
    if (draft.n) field.current?.focus();
  }, [draft.n]);

  if (!data.canPost)
    return (
      <p className="mv-ro">
        {below}
        This room is archived. You can read it but not post.
      </p>
    );

  const post = () => {
    const text = body.trim();
    field.current?.focus();
    if (!text) return setHint(true);
    setBody("");
    onSend(text);
  };

  return (
    <div className="mv-composer">
      {below}
      <div className="mv-cbox">
        <textarea
          ref={field}
          rows={1}
          value={body}
          placeholder={placeholder}
          aria-label={label}
          onChange={(e) => {
            setBody(e.target.value);
            setHint(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              post();
            }
          }}
        />
        <button type="button" className="mv-post" aria-disabled={!body.trim() || undefined} aria-describedby="mv-post-hint" onClick={post}>
          Post
        </button>
      </div>
      <p id="mv-post-hint" className={hint ? "mv-hint" : "mv-hint mv-hint-sr"} role={hint ? "status" : undefined}>
        {hint ? `Write ${notes ? "a note" : "a message"} first.` : `Post is available once you write ${notes ? "a note" : "a message"}.`}
      </p>
    </div>
  );
}
