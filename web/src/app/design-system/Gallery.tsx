"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  CORRIDOR_PLATE,
  DecisionGlyph,
  Disc,
  DiscStack,
  GlassButton,
  GlassPopover,
  GlassSearch,
  GlassSwitcher,
  MotionProvider,
  Panel,
  PopoverSections,
  ROOM_ICON_KEYS,
  ROOM_PLATES,
  RoomIcon,
  StatusMark,
  Toast,
  pickRoomIcon,
  pickRoomPlate,
  suggestRoomIcons,
  useSpringy,
  type PopSection,
  type SearchToken,
} from "@/ui";
import { ROOM_ICON_LABELS, type RoomIconKey } from "@/ui/room-identity";
import { ControlsDemo } from "./ControlsDemo";
import "./gallery.css";
import { forceCssFallbackIfAsked } from "./fallback";

// Runs before any glass surface mounts, so the kit finds no WebGL2 when ?fallback=1.
const FALLBACK_NOW = forceCssFallbackIfAsked();
const noop = () => () => {};

const PEOPLE = [
  { id: "maya", name: "Maya Okafor", initials: "MO" },
  { id: "dev", name: "Dev Rao", initials: "DR" },
  { id: "sam", name: "Sam Lindgren", initials: "SL" },
  { id: "lena", name: "Lena Voss", initials: "LV" },
  { id: "priya", name: "Priya Nair", initials: "PN" },
  { id: "tomas", name: "Tomas Weber", initials: "TW" },
  { id: "aiko", name: "Aiko Sato", initials: "AS" },
  { id: "marcus", name: "Marcus Bell", initials: "MB" },
  { id: "noor", name: "Noor Haddad", initials: "NH" },
  { id: "jonas", name: "Jonas Eriksson", initials: "JE" },
  { id: "ines", name: "Ines Duarte", initials: "ID" },
  { id: "kofi", name: "Kofi Mensah", initials: "KM" },
];

const SWATCHES: [string, string, string][] = [
  ["ink", "var(--ink)", "Text, primary button"],
  ["muted", "var(--muted)", "Secondary text"],
  ["line", "var(--line)", "Dividers"],
  ["sheet", "var(--sheet)", "Reading sheet"],
  ["sheet-card", "var(--sheet-card)", "Card on a sheet"],
  ["attn", "var(--attn)", "Waiting on you, Against"],
  ["evidence", "var(--evidence)", "For"],
  ["room-floor", "var(--room-floor)", "Behind the room"],
];

const VIEWS = {
  decisions: { width: "var(--pw-decisions)", name: "Decisions", rows: 5 },
  tasks: { width: "var(--pw-tasks)", name: "Tasks", rows: 3 },
  messages: { width: "var(--pw-messages)", name: "Messages", rows: 7 },
  leads: { width: "var(--pw-leads)", name: "Leads", rows: 2 },
} as const;
type ViewKey = keyof typeof VIEWS;

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="ds-sec" aria-labelledby={`h-${id}`} data-section={id}>
      <h2 id={`h-${id}`}>{title}</h2>
      {note ? <p className="ds-note">{note}</p> : null}
      {children}
    </section>
  );
}

function Springy({ label, opts }: { label: string; opts: { press?: boolean; hover?: boolean; open?: boolean } }) {
  const ref = useSpringy<HTMLButtonElement>(opts);
  return (
    <button ref={ref} type="button" className="ds-tile" data-testid={`springy-${label}`}>
      {label}
    </button>
  );
}

function Pressable() {
  const [n, setN] = useState(0);
  return (
    <div className="ds-row">
      <GlassButton variant="primary" onClick={() => setN((v) => v + 1)}>
        Press me
      </GlassButton>
      <span data-testid="press-count" className="ds-note">
        Pressed {n} {n === 1 ? "time" : "times"}
      </span>
    </div>
  );
}

function PopoverDemos() {
  const [open, setOpen] = useState<"icon" | "edge" | "bottom" | null>(null);
  const [icon, setIcon] = useState<RoomIconKey>("coin");
  const [photo, setPhoto] = useState("pro-launch");
  const iconBtn = useRef<HTMLSpanElement>(null);
  const edgeBtn = useRef<HTMLSpanElement>(null);
  const bottomBtn = useRef<HTMLSpanElement>(null);
  const close = () => setOpen(null);

  const sug = suggestRoomIcons("EU billing", icon);
  const mk = (k: RoomIconKey) => ({ value: k, label: ROOM_ICON_LABELS[k], checked: k === icon, icon: <RoomIcon name={k} size={19} /> });
  const sections: PopSection[] = [
    { id: "photo", heading: "Photo", layout: "photos", role: "radiogroup", items: ROOM_PLATES.map((p) => ({ value: p.id, label: p.label, img: p.src, checked: p.id === photo })) },
    { id: "icon", heading: "Suggested icons", layout: "suggest", role: "radiogroup", items: sug.map(mk) },
    { id: "icon", fold: "More icons", layout: "icons", role: "radiogroup", items: ROOM_ICON_KEYS.filter((k) => !sug.includes(k)).map(mk) },
  ];
  const onPick = (sec: string, v: string) => (sec === "photo" ? setPhoto(v) : setIcon(v as RoomIconKey));
  const list: PopSection[] = [
    { id: "show", heading: "Show", role: "radiogroup", items: [{ value: "all", label: "All", count: 53, checked: true }, { value: "people", label: "People", count: 31 }, { value: "dec", label: "Decisions and tasks", count: 14 }] },
  ];

  return (
    <div className="ds-stage" data-testid="popover-stage">
      <div className="ds-row ds-between">
        <span ref={iconBtn} className="inline-flex">
          <GlassButton variant="quiet" size="sm" icon="rooms" aria-haspopup="dialog" aria-expanded={open === "icon"} onClick={() => setOpen(open === "icon" ? null : "icon")}>
            Change icon and photo
          </GlassButton>
        </span>
        <span ref={edgeBtn} className="inline-flex" data-testid="edge-anchor">
          <GlassButton variant="primary" size="sm" aria-haspopup="dialog" aria-expanded={open === "edge"} onClick={() => setOpen(open === "edge" ? null : "edge")}>
            Open at the edge
          </GlassButton>
        </span>
      </div>
      <div className="ds-row ds-end ds-tall">
        <span ref={bottomBtn} className="inline-flex" data-testid="bottom-anchor">
          <GlassButton variant="secondary" size="sm" aria-haspopup="dialog" aria-expanded={open === "bottom"} onClick={() => setOpen(open === "bottom" ? null : "bottom")}>
            Open near the bottom (flips up)
          </GlassButton>
        </span>
      </div>
      <GlassPopover open={open === "icon"} onClose={close} anchorRef={iconBtn} label="Change icon and photo for EU billing" width={340}>
        <PopoverSections sections={sections} onPick={onPick} />
      </GlassPopover>
      <GlassPopover open={open === "edge"} onClose={close} anchorRef={edgeBtn} label="Filter messages" placement="bottom" width={280}>
        <PopoverSections sections={list} onPick={close} />
      </GlassPopover>
      <GlassPopover open={open === "bottom"} onClose={close} anchorRef={bottomBtn} label="Filter, flipped" placement="bottom" width={280}>
        <PopoverSections sections={list} onPick={close} />
      </GlassPopover>
    </div>
  );
}

function SearchDemo() {
  const [q, setQ] = useState("");
  const [tokens, setTokens] = useState<SearchToken[]>([
    { id: "people", label: "People" },
    { id: "mentions", label: "Mentions of you" },
  ]);
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  return (
    <div className="ds-stage ds-stage-short">
      <div className="max-w-xl">
        <GlassSearch
          value={q}
          onChange={setQ}
          placeholder="Search messages, people, decisions"
          tokens={tokens}
          onRemoveToken={(id) => setTokens((t) => t.filter((x) => x.id !== id))}
          count={q ? "3 results" : undefined}
          filter={{ expanded: open, onToggle: () => setOpen((o) => !o), controls: "ds-filter-pop" }}
          filterAnchorRef={anchor}
        />
        <GlassPopover id="ds-filter-pop" open={open} onClose={() => setOpen(false)} anchorRef={anchor} label="Filter messages" width={260}>
          <PopoverSections
            sections={[{ id: "show", heading: "Show", role: "radiogroup", items: [{ value: "all", label: "All", count: 53, checked: true }, { value: "people", label: "People", count: 31 }] }]}
            onPick={() => setOpen(false)}
          />
        </GlassPopover>
      </div>
    </div>
  );
}

function SwitcherDemo() {
  const [v, setV] = useState("decisions");
  return (
    <div className="ds-stage ds-stage-short">
      <div className="mx-auto max-w-[480px]">
        <GlassSwitcher
          value={v}
          onChange={setV}
          items={[
            { value: "decisions", label: "Decisions", count: 5, waitingOnYou: true },
            { value: "tasks", label: "Tasks", count: 8 },
            { value: "messages", label: "Messages", count: 53 },
          ]}
        />
      </div>
    </div>
  );
}

function ToastDemo() {
  const [open, setOpen] = useState(false);
  const [undone, setUndone] = useState(false);
  return (
    <div className="ds-row">
      <GlassButton variant="secondary" size="sm" onClick={() => { setUndone(false); setOpen(true); }}>
        Show toast
      </GlassButton>
      <span className="ds-note" data-testid="toast-state">
        {undone ? "Undone" : open ? "Showing" : "Hidden"}
      </span>
      <Toast open={open} message="Agreed: EU billing, in Pro launch" actionLabel="Undo" onAction={() => setUndone(true)} onDismiss={() => setOpen(false)} />
    </div>
  );
}

function PanelDemo() {
  const [view, setView] = useState<ViewKey>("decisions");
  const v = VIEWS[view];
  return (
    <div className="ds-wall">
      <div className="ds-row ds-wall-ctl">
        {(Object.keys(VIEWS) as ViewKey[]).map((k) => (
          <GlassButton key={k} size="sm" variant={k === view ? "primary" : "quiet"} onClick={() => setView(k)}>
            {VIEWS[k].name}
          </GlassButton>
        ))}
      </div>
      <div className="ds-wall-stage">
        <Panel
          viewKey={view}
          width={v.width}
          title={v.name}
          caption="Acme / Pro launch"
          actions={<StatusMark>Waiting on you</StatusMark>}
        >
          <ul className="ds-list">
            {Array.from({ length: v.rows }, (_, i) => (
              <li key={i}>
                <DecisionGlyph /> <strong>Should EU buyers pay in euros?</strong>
                <span className="ds-note"> Rethink if churn passes 4% · now 4.6%</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function IdentityDemo() {
  const [name, setName] = useState("EU billing");
  return (
    <div>
      <label className="ds-field">
        <span>Room name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <p className="ds-note" data-testid="identity-out">
        Auto icon: <strong>{pickRoomIcon(name)}</strong>. Suggested: {suggestRoomIcons(name).join(", ")}. Photo (empty floor): <strong>{pickRoomPlate(name, []).label}</strong>.
      </p>
      <div className="ds-icons">
        {ROOM_ICON_KEYS.map((k) => (
          <span key={k} className="ds-icon" title={ROOM_ICON_LABELS[k]}>
            <RoomIcon name={k} size={22} />
            <small>{k}</small>
          </span>
        ))}
      </div>
      <div className="ds-plates">
        {ROOM_PLATES.map((p) => (
          <figure key={p.id} style={{ backgroundImage: `url(${p.src})` }}>
            <figcaption>{p.label}</figcaption>
          </figure>
        ))}
        <figure style={{ backgroundImage: `url(${CORRIDOR_PLATE})` }}>
          <figcaption>Hallway</figcaption>
        </figure>
      </div>
    </div>
  );
}

export function Gallery() {
  const [reduced, setReduced] = useState(false);
  const FALLBACK = useSyncExternalStore(noop, () => FALLBACK_NOW, () => false);
  return (
    <MotionProvider reduced={reduced ? true : null}>
      <main className="ds" data-fallback={FALLBACK ? "css" : "glass"} data-reduced={reduced ? "on" : "off"}>
        <header className="ds-head">
          <h1>Design system</h1>
          <p className="ds-note">
            Round 8f of the glass room. Glass is for controls, rims and overlays; reading text sits on solid sheets.
          </p>
          <div className="ds-row">
            <label className="ds-check">
              <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} />
              Reduce motion (Rooms parts)
            </label>
            <a className="ds-link" href={FALLBACK ? "/design-system" : "/design-system?fallback=1"} data-testid="fallback-toggle">
              {FALLBACK ? "Use glass (WebGL2)" : "Force CSS fallback (no WebGL2)"}
            </a>
            <span className="ds-note">
              Mode: {FALLBACK ? "CSS fallback" : "glass"}. The kit also follows the system reduced-motion setting.
            </span>
          </div>
        </header>

        <Section id="tokens" title="Tokens" note="Defined in src/app/globals.css. Light only; dark tokens have a marked place there.">
          <div className="ds-swatches">
            {SWATCHES.map(([n, v, use]) => (
              <div key={n} className="ds-swatch">
                <i style={{ background: v }} />
                <b>{n}</b>
                <span>{use}</span>
              </div>
            ))}
          </div>
          <div className="ds-swatches">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="ds-swatch ds-swatch-sm">
                <i style={{ background: `var(--disc-${i + 1})` }} />
                <b>disc-{i + 1}</b>
              </div>
            ))}
          </div>
          <div className="ds-type">
            <p style={{ fontSize: "var(--t-panel)", fontWeight: 700 }}>Panel title 26 px</p>
            <p style={{ fontSize: "var(--t-item)", fontWeight: 700 }}>Item title 17 px</p>
            <p style={{ fontSize: "var(--t-meta)", color: "var(--muted)" }}>Meta and captions 14 px</p>
            <p style={{ fontFamily: "var(--font-mono)", fontSize: "var(--t-meta)" }}>Geist Mono: 4.6% · 18 Feb · R-142</p>
          </div>
          <dl className="ds-facts">
            <div><dt>Radii</dt><dd>sheet 24, popover 20, card 22, pill full</dd></div>
            <div><dt>Panel widths</dt><dd>decisions 840, tasks 800, leads 760, messages 680 (px, capped by the viewport)</dd></div>
            <div><dt>Motion</dt><dd>ease cubic-bezier(.22,1,.36,1); spring stiffness 420, damping 26; panel morph 420 ms with about 2% overshoot; reduced motion 160 ms fades</dd></div>
          </dl>
        </Section>

        <Section id="buttons" title="GlassButton" note="Variants primary, secondary, quiet. Sizes md and sm. Disabled is lighter, not broken.">
          <div className="ds-stage">
            {(["primary", "secondary", "quiet"] as const).map((variant) => (
              <div className="ds-row" key={variant}>
                <GlassButton variant={variant}>{`${variant} md`}</GlassButton>
                <GlassButton variant={variant} size="sm">{`${variant} sm`}</GlassButton>
                <GlassButton variant={variant} icon="back">Back</GlassButton>
                <GlassButton variant={variant} icon="forward">Next</GlassButton>
                <GlassButton variant={variant} icon="rooms" size="sm">All rooms</GlassButton>
                <GlassButton variant={variant} disabled>Disabled</GlassButton>
              </div>
            ))}
            <Pressable />
          </div>
        </Section>

        <Section id="switcher" title="GlassSwitcher" note="Bottom view switcher: counts, and a red marker with words for what waits on you.">
          <SwitcherDemo />
        </Section>

        <Section id="search" title="GlassSearch" note="Removable filter tokens and a Filter trigger that opens a popover.">
          <SearchDemo />
        </Section>

        <Section id="popover" title="GlassPopover" note="Anchored to its trigger with a pointer. It flips or slides to stay inside the viewport.">
          <PopoverDemos />
        </Section>

        <Section id="springy" title="useSpringy and Toast" note="Squash and stretch of at most about 6 percent. Interruptible. Press, hover and open.">
          <div className="ds-row">
            <Springy label="press" opts={{ press: true }} />
            <Springy label="hover" opts={{ hover: true }} />
            <Springy label="press + hover" opts={{ press: true, hover: true }} />
          </div>
          <ToastDemo />
        </Section>

        <Section id="parts" title="Reading parts" note="Solid, never glass.">
          <div className="ds-row">
            <Disc name="Maya Okafor" initials="MO" tone={1} />
            <Disc name="Dev Rao" initials="DR" tone={2} size="lg" />
            <Disc name="Sam Lindgren" initials="SL" tone={3} size="sm" />
            <DiscStack people={PEOPLE.slice(0, 2)} />
            <DiscStack people={PEOPLE.slice(0, 5)} />
            <DiscStack people={PEOPLE} showCount />
          </div>
          <div className="ds-row">
            <StatusMark />
            <StatusMark kind="quiet">Settled</StatusMark>
            <StatusMark kind="quiet">Rethink proposed</StatusMark>
            <span className="ds-note"><DecisionGlyph title="Decision" /> Decision glyph</span>
          </div>
          <PanelDemo />
        </Section>

        <Section id="identity" title="Room identity" note="24 line icons and 13 photos. A new room gets an icon from its name and a photo no other room on the floor has.">
          <IdentityDemo />
        </Section>

        <Section id="controls" title="Controls" note="Buttons, fields, choices and the small answers they give. Classes start with rc-.">
          <ControlsDemo />
        </Section>
      </main>
    </MotionProvider>
  );
}
