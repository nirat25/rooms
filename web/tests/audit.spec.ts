import { mkdirSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { auditWorld, consentUrl, settle, type World } from "./audit-world";
import { openChangeLook } from "./helpers";
import { e2eStore } from "./seed-team";
import { limit } from "./limits";

// The R4-T9 audit: accessibility (axe and keyboard), phone and tablet layouts, reduced motion, text contrast of
// glass over every room photo, and the no-WebGL fallback. One seeded team is shared by all tests in this file.
// Light mode only: dark mode is out of scope for this pass.


let w: World | null = null;
test.beforeAll(async ({ browser }) => {
  w = await auditWorld(browser);
});
test.afterAll(async () => {
  await w?.ctx.close();
});
const world = (): World => {
  test.skip(!w, "needs the SQLite e2e store");
  return w!;
};

type Screen = { name: string; url: string; kind: "room" | "hall" | "plain"; prepare?: (page: Page) => Promise<void>; anon?: boolean };

function screens(x: World): Screen[] {
  const main = `/t/${x.team}/r/${x.seeded.mainSlug}`;
  const leads = `/t/${x.team}/r/${x.seeded.leadsSlug}`;
  return [
    { name: "hallway-ring", url: `/t/${x.team}`, kind: "hall" },
    {
      name: "hallway-list",
      url: `/t/${x.team}`,
      kind: "hall",
      prepare: async (p) => {
        await p.getByRole("button", { name: "List view" }).click();
        await expect(p.getByRole("list", { name: "All rooms" })).toBeVisible();
      },
    },
    {
      name: "hallway-change-popover",
      url: `/t/${x.team}`,
      kind: "hall",
      prepare: async (p) => {
        await openChangeLook(p);
        await expect(p.getByRole("dialog", { name: "Change icon and photo" })).toBeVisible();
      },
    },
    { name: "room-decisions", url: `${main}?view=decisions`, kind: "room" },
    { name: "room-decision-detail", url: `${main}?view=decisions&d=D-3`, kind: "room" },
    { name: "room-tasks", url: `${main}?view=tasks`, kind: "room" },
    { name: "room-messages", url: `${main}?view=messages`, kind: "room" },
    {
      name: "room-people-popover",
      url: `${main}?view=decisions`,
      kind: "room",
      prepare: async (p) => {
        await p.getByRole("button", { name: /Show who is in this room/ }).click();
        await expect(p.getByRole("dialog", { name: "People in this room" })).toBeVisible();
      },
    },
    { name: "leads-decision-log", url: `${leads}?view=decisions`, kind: "room" },
    { name: "leads-notes", url: `${leads}?view=messages`, kind: "room" },
    { name: "connect", url: `/t/${x.team}/connect`, kind: "plain" },
    { name: "connected-apps", url: `/t/${x.team}/tokens`, kind: "plain" },
    { name: "sign-in", url: "/signin", kind: "plain", anon: true },
    { name: "sign-up", url: "/signup", kind: "plain", anon: true },
  ];
}

async function open(page: Page, s: Screen) {
  await page.goto(s.url);
  await settle(page, s.kind);
  await s.prepare?.(page);
  await page.waitForTimeout(500);
}

async function withScreens<T>(x: World, fn: (page: Page, s: Screen) => Promise<T>, extra?: (page: Page) => Promise<Screen[]>) {
  const anon = await x.ctx.browser()!.newContext({ viewport: { width: 1440, height: 900 } });
  const anonPage = await anon.newPage();
  const all = [...screens(x), ...(extra ? await extra(x.page) : [])];
  const out: T[] = [];
  for (const s of all) {
    const page = s.anon ? anonPage : x.page;
    out.push(await fn(page, s));
  }
  await anon.close();
  return out;
}

const AUDIT_DIR = "test-results/audit";
const record = (name: string, data: unknown) => {
  mkdirSync(AUDIT_DIR, { recursive: true });
  writeFileSync(`${AUDIT_DIR}/${name}.json`, JSON.stringify(data, null, 2));
};

// ---------- 1. axe ----------

test("axe: no serious or critical findings on every screen", async () => {
  test.setTimeout(limit(300_000));
  const x = world();
  const bad: unknown[] = [];
  const minor: unknown[] = [];
  const consent = async (page: Page): Promise<Screen[]> => [{ name: "consent", url: await consentUrl(page), kind: "plain" }];
  await withScreens(
    x,
    async (page, s) => {
      await open(page, s);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      for (const v of r.violations) {
        const row = { screen: s.name, id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map((n) => `${n.target.join(" ")} :: ${(n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 200)}`) };
        (v.impact === "serious" || v.impact === "critical" ? bad : minor).push(row);
      }
    },
    consent,
  );
  record("axe-moderate-and-minor", minor);
  record("axe-serious-and-critical", bad);
  expect(bad).toEqual([]);
});

// ---------- consent page copy and sign-in continuity ----------

test("consent: one short heading, the app's home host, where you go back to, and sign-up keeps the request", async ({ browser }) => {
  test.setTimeout(limit(120_000));
  const x = world();
  const url = await consentUrl(x.page);
  await x.page.goto(url);
  await expect(x.page.getByRole("heading", { level: 1 })).toHaveText(/^Let Claude use your rooms at Acme .+\?$/);
  await expect(x.page.getByText("Claude · claude.ai")).toBeVisible();
  await expect(x.page.getByText("Then you go back to claude.ai")).toBeVisible();
  await expect(x.page.getByRole("link", { name: "Connected apps" })).toHaveAttribute("href", `/t/${x.team}/tokens`);
  await expect(x.page.getByText("Agent tokens")).toHaveCount(0);

  // Signed out: the same app line, and "Create one" returns to this very request after sign-up.
  const anon = await browser.newContext();
  const page = await anon.newPage();
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Sign in to Rooms to continue" })).toBeVisible();
  await expect(page.getByText("Claude · claude.ai")).toBeVisible();
  await page.getByRole("link", { name: "Create one" }).click();
  await expect(page).toHaveURL(/\/signup\?next=%2Foauth%2Fauthorize/);
  await page.getByLabel("Name").fill("Pat Newcomer");
  await page.getByLabel("Email").fill(`pat-${x.id}@example.com`);
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/oauth\/authorize\?/);
  await expect(page.getByRole("heading", { name: "You are not in a team yet" })).toBeVisible();
  // Only this app's authorization page may follow sign-up.
  await page.goto("/signup?next=https%3A%2F%2Fevil.example%2F");
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  await anon.close();
});

// ---------- 2. keyboard ----------

type Stop = { tag: string; name: string; visible: boolean; ring: boolean };

/** Press Tab `n` times and describe where focus lands. `ring` is true when something visibly marks the focus. */
async function tabWalk(page: Page, n: number): Promise<Stop[]> {
  const stops: Stop[] = [];
  for (let i = 0; i < n; i++) {
    await page.keyboard.press("Tab");
    const s = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
      const shadow = cs.boxShadow !== "none";
      // A ring may sit on a parent (the glass pill around a hidden input) or a child.
      const near = [el.parentElement, el.closest("label, [data-glass-host], [role=radio]"), ...Array.from(el.children)].filter((e): e is HTMLElement => !!e);
      const ownRing = outline || shadow || near.some((e) => { const c = getComputedStyle(e); return (c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== "none"; });
      const name = el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 40) || el.getAttribute("name") || el.tagName;
      return { tag: el.tagName.toLowerCase(), name, visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight, ring: ownRing };
    });
    if (!s) break;
    if (s.tag === "nextjs-portal") continue; // the Next.js dev overlay, not part of the app
    stops.push(s);
  }
  return stops;
}

test("keyboard: every flow is reachable, focus is visible, popovers return focus, nothing traps", async () => {
  test.setTimeout(limit(240_000));
  const x = world();
  const page = x.page;
  const main = `/t/${x.team}/r/${x.seeded.mainSlug}`;
  const problems: string[] = [];
  const check = (where: string, stops: Stop[]) => {
    if (stops.length < 3) problems.push(`${where}: only ${stops.length} tab stops`);
    for (const s of stops) {
      if (!s.visible) problems.push(`${where}: focus moved to "${s.name}" but it is not on screen`);
      if (!s.ring) problems.push(`${where}: "${s.name}" (${s.tag}) shows no focus ring`);
    }
  };

  // Hallway: tab stops, arrow keys turn the ring, Enter goes in.
  await page.goto(`/t/${x.team}`);
  await settle(page, "hall");
  check("hallway", await tabWalk(page, 14));
  await page.locator(".hw-stage").focus();
  const before = await page.locator(".hw-cap").textContent();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".hw-cap")).not.toHaveText(before ?? "");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".hw-cap")).toHaveText(before ?? "");
  // The "..." menu opens from the keyboard and Escape closes it, returning focus to its button. Its one item
  // opens the Change popover, which traps Tab inside, and Escape returns focus to the "..." button.
  const change = page.getByRole("button", { name: /^More for/ });
  await change.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Change icon or photo" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  if (!(await change.evaluate((el) => el === document.activeElement))) problems.push("Card menu: Escape did not return focus to the button");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Change icon and photo" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 30; i++) await page.keyboard.press("Tab");
  if (!(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')))) problems.push("Change popover: Tab left the popover");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  if (!(await change.evaluate((el) => el === document.activeElement))) problems.push("Change popover: Escape did not return focus to the button");

  // Room: switcher by arrow keys, rows by Enter, the reopen answer by keyboard.
  await page.goto(`${main}?view=decisions`);
  await settle(page, "room");
  check("room decisions", await tabWalk(page, 16));
  const tab = page.getByRole("radio", { name: /^Decisions/ });
  await tab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/view=tasks/);
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/view=messages/);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(/view=decisions/);
  const row = page.locator('[data-item-ref="D-3"] button').first();
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/d=D-3/);
  // Index and document sit side by side: the document shows and focus stays on the chosen row, so the arrow keys and Tab continue from there.
  await expect(page.getByRole("heading", { name: "Which cloud region for EU data?" })).toBeVisible();
  await expect(row).toBeFocused();
  await expect(row).toHaveAttribute("aria-current", "true");
  check("decision detail", await tabWalk(page, 12));
  await page.getByRole("button", { name: "Keep the decision" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("You kept the decision.")).toBeVisible();
  // Undo is a real button in tab order while the toast shows.
  const undo = page.getByRole("button", { name: "Undo" });
  await undo.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("You took back your keep.")).toBeVisible();

  // Tasks: claim with the keyboard.
  await page.goto(`${main}?view=tasks`);
  await settle(page, "room");
  check("tasks", await tabWalk(page, 12));
  const claim = page.getByRole("button", { name: /^Claim/ }).first();
  await claim.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /^Release|Done|Complete/ }).first()).toBeVisible();

  // Messages: type and post with the keyboard, search with Escape to clear.
  await page.goto(`${main}?view=messages`);
  await settle(page, "room");
  check("messages", await tabWalk(page, 12));
  const search = page.getByRole("searchbox", { name: "Search messages" });
  await search.focus();
  await page.keyboard.type("invoice");
  await expect(page.locator(".lg-search-count")).toContainText("found");
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  const box = page.getByRole("textbox", { name: "Write to the room" });
  await box.focus();
  await page.keyboard.type("Keyboard only post");
  await page.keyboard.press("Enter");
  await expect(page.locator(".mv-row").last()).toContainText("Keyboard only post");

  // Connect, consent.
  await page.goto(`/t/${x.team}/connect`);
  check("connect", await tabWalk(page, 12));
  await page.goto(await consentUrl(page));
  const stops = await tabWalk(page, 8);
  check("consent", stops);
  if (!stops.some((s) => s.name === "Allow") || !stops.some((s) => s.name === "Cancel")) problems.push("consent: Allow and Cancel are not both reachable by Tab");

  record("keyboard-problems", problems);
  expect(problems).toEqual([]);
});

// ---------- 3. phone and tablet ----------

const SIZES = [
  { w: 390, h: 844, name: "phone" },
  { w: 768, h: 1024, name: "tablet" },
  { w: 1024, h: 1366, name: "tablet-large" },
] as const;

/** Layout faults on the current page: sideways scroll, clipped or covered controls, a panel under the switcher. */
async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${vw})`);
    const label = (el: Element) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${String(el.className).split(/\s+/).slice(0, 2).join(".")} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)}"`;
    const sel = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=radio], [role=button]';
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      if (el.closest("[inert], [aria-hidden=true], .hw-card:not([data-front=true]), .rm-ghost")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.left < -1 || r.right > vw + 1) out.push(`control outside the screen horizontally: ${label(el)} (${Math.round(r.left)}..${Math.round(r.right)} of ${vw})`);
      // Clipped by an ancestor that hides overflow.
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === "hidden" || cs.overflowX === "clip") {
          const pr = p.getBoundingClientRect();
          if (r.left < pr.left - 1 || r.right > pr.right + 1) {
            out.push(`control clipped by ${label(p)}: ${label(el)}`);
            break;
          }
        }
      }
      // Covered: the point at its centre belongs to something else (for example the switcher or composer).
      // Not counted: content scrolled out of its own scroll area, and anything under an open popover (it overlays by design).
      const cx = Math.min(Math.max(r.left + r.width / 2, 0), vw - 1);
      const cy = r.top + r.height / 2;
      let scrolledOut = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (/(auto|scroll|hidden|clip)/.test(cs.overflowY) && p !== document.documentElement) {
          const pr = p.getBoundingClientRect();
          if (cy < pr.top || cy > pr.bottom) scrolledOut = true;
        }
      }
      if (!scrolledOut && cy >= 0 && cy < innerHeight) {
        const top = document.elementFromPoint(cx, cy);
        if (top && top !== el && !el.contains(top) && !top.contains(el) && !el.closest("label")?.contains(top) && !top.closest("[role=dialog], .lg-pop-shell")) {
          out.push(`control covered: ${label(el)} by ${label(top)}`);
        }
      }
    }
    // The room's panel must end above the switcher.
    const nav = document.querySelector(".rs-bottom")?.getBoundingClientRect();
    const frame = document.querySelector(".rm-frame")?.getBoundingClientRect();
    if (nav && frame && frame.bottom > nav.top + 1) out.push(`panel runs under the switcher (${Math.round(frame.bottom)} > ${Math.round(nav.top)})`);
    const composer = document.querySelector(".mv-composer")?.getBoundingClientRect();
    if (nav && composer && composer.bottom > nav.top + 1) out.push(`composer runs under the switcher (${Math.round(composer.bottom)} > ${Math.round(nav.top)})`);
    // The last thing in a scroll area can be reached above the switcher.
    const sc = document.querySelector<HTMLElement>(".rm-scroll");
    if (sc && nav) {
      sc.scrollTop = sc.scrollHeight;
      const last = Array.from(sc.querySelectorAll<HTMLElement>("li, article, section, p, .mv-row")).filter((e) => e.checkVisibility()).pop();
      if (last && last.getBoundingClientRect().bottom > nav.top + 1) out.push(`end of the content is under the switcher: ${label(last)}`);
      sc.scrollTop = 0;
    }
    return out;
  });
}

test("layouts: phone and both tablet sizes have no sideways scroll, clipped or covered controls", async () => {
  test.setTimeout(limit(420_000));
  const x = world();
  const found: string[] = [];
  const consent = async (page: Page): Promise<Screen[]> => [{ name: "consent", url: await consentUrl(page), kind: "plain" }];
  for (const size of SIZES) {
    await x.page.setViewportSize({ width: size.w, height: size.h });
    await withScreens(
      x,
      async (page, s) => {
        await page.setViewportSize({ width: size.w, height: size.h });
        await open(page, s);
        for (const p of await layoutProblems(page)) found.push(`${size.name} ${size.w}x${size.h} / ${s.name}: ${p}`);
      },
      consent,
    );
  }
  await x.page.setViewportSize({ width: 1440, height: 900 });
  record("layout-problems", found);
  expect(found).toEqual([]);
});

// ---------- 4. reduced motion ----------

/** Samples `read()` on every frame for `ms` and returns how many different values it saw. */
async function distinctOverFrames(page: Page, read: string, ms: number, trigger: () => Promise<void>): Promise<number> {
  await page.evaluate(
    ({ read, ms }) => {
      const w = window as unknown as { __seen?: Set<string> };
      w.__seen = new Set();
      const fn = new Function(`return (${read})()`);
      const t0 = performance.now();
      const loop = () => {
        w.__seen!.add(String(fn()));
        if (performance.now() - t0 < ms) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    },
    { read, ms },
  );
  await trigger();
  await page.waitForTimeout(ms + 100);
  return page.evaluate(() => (window as unknown as { __seen: Set<string> }).__seen.size);
}

const RING_SIGNATURE = `() => Array.from(document.querySelectorAll('.hw-card')).map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)].join(','); }).join('|')`;
const PANEL_SIGNATURE = `() => { const f = document.querySelector('.rm-frame'); if (!f) return ''; const r = f.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }`;
const SWITCHER_SIGNATURE = `() => Array.from(document.querySelectorAll('.rs-bottom *')).map((e) => getComputedStyle(e).transform).filter((t) => t !== 'none').join('|')`;

/** Properties that finite animations and transitions touch right now, other than opacity. */
async function movingProperties(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = new Set<string>();
    for (const a of document.getAnimations()) {
      const t = a.effect?.getTiming();
      if (t && t.iterations === Infinity) continue; // an idle loop, not a response to input
      const target = (a.effect as KeyframeEffect | null)?.target as HTMLElement | null;
      if (!target || target.closest(".rm-ghost")) continue;
      for (const k of (a.effect as KeyframeEffect).getKeyframes()) {
        for (const prop of Object.keys(k)) {
          if (["offset", "easing", "composite", "computedOffset", "opacity", "visibility", "color", "backgroundColor", "borderColor", "boxShadow", "background"].includes(prop)) continue;
          found.add(`${prop} on ${target.tagName.toLowerCase()}.${String(target.className).split(/\s+/)[0]} (${(a as CSSTransition).transitionProperty ?? (a as CSSAnimation).animationName ?? "script"})`);
        }
      }
    }
    return [...found];
  });
}

test("reduced motion: the ring and the panel fade instead of moving, and no spring or slide remains", async ({ browser }) => {
  test.setTimeout(limit(240_000));
  const x = world();
  const problems: string[] = [];
  const main = `/t/${x.team}/r/${x.seeded.mainSlug}`;

  // Control: with motion on, the same probes see many frames, so the probes can tell the difference.
  const normal = await x.ctx.newPage();
  await normal.goto(`/t/${x.team}`);
  await settle(normal, "hall");
  await normal.locator(".hw-stage").focus();
  const ringMoving = await distinctOverFrames(normal, RING_SIGNATURE, 900, () => normal.keyboard.press("ArrowRight"));
  expect(ringMoving, "the ring spring is visible to the probe").toBeGreaterThan(4);
  await normal.goto(`${main}?view=decisions`);
  await settle(normal, "room");
  const panelMoving = await distinctOverFrames(normal, PANEL_SIGNATURE, 1000, () => normal.getByRole("radio", { name: /^Tasks/ }).click());
  expect(panelMoving, "the panel morph is visible to the probe").toBeGreaterThan(3);
  await normal.close();

  const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", storageState: await x.ctx.storageState() });
  const page = await rctx.newPage();
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);

  await page.goto(`/t/${x.team}`);
  await settle(page, "hall");
  await page.locator(".hw-stage").focus();
  const ring = await distinctOverFrames(page, RING_SIGNATURE, 900, () => page.keyboard.press("ArrowRight"));
  if (ring > 2) problems.push(`ring: ${ring} different positions while turning (should jump once)`);
  await openChangeLook(page);
  await expect(page.getByRole("dialog", { name: "Change icon and photo" })).toBeVisible();
  problems.push(...(await movingProperties(page)).map((m) => `change popover: ${m}`));
  await page.keyboard.press("Escape");

  await page.goto(`${main}?view=decisions`);
  await settle(page, "room");
  const switcher = await distinctOverFrames(page, SWITCHER_SIGNATURE, 900, () => page.getByRole("radio", { name: /^Tasks/ }).click());
  if (switcher > 2) problems.push(`switcher: ${switcher} different transforms while changing view`);
  await page.waitForTimeout(600);
  const panel = await distinctOverFrames(page, PANEL_SIGNATURE, 1000, () => page.getByRole("radio", { name: /^Messages/ }).click());
  if (panel > 2) problems.push(`panel: ${panel} different sizes while changing view (should change once)`);
  problems.push(...(await movingProperties(page)).map((m) => `view change: ${m}`));

  // Popover, search clear button, evidence fold, task fold, toast.
  await page.waitForTimeout(600);
  const search = page.getByRole("searchbox", { name: "Search messages" });
  await search.fill("invoice");
  problems.push(...(await movingProperties(page)).map((m) => `search: ${m}`));
  await page.getByRole("button", { name: /Show who is in this room/ }).click();
  problems.push(...(await movingProperties(page)).map((m) => `people popover: ${m}`));
  await page.keyboard.press("Escape");
  await page.goto(`${main}?view=decisions&d=D-1`);
  await settle(page, "room");
  // Evidence is open by default now, so there is no fold. Picking another decision in the index must not move anything.
  await page.locator('[data-item-ref="D-2"] button').click();
  await expect(page.getByRole("heading", { name: "Offer an annual plan?" })).toBeVisible();
  problems.push(...(await movingProperties(page)).map((m) => `decision switch: ${m}`));
  await page.goto(`${main}?view=tasks`);
  await settle(page, "room");
  const fold = page.locator(".tk-fold").first();
  if (await fold.count()) {
    await fold.click();
    problems.push(...(await movingProperties(page)).map((m) => `task fold: ${m}`));
  }
  await page.getByRole("button", { name: /^Claim/ }).first().click();
  await page.waitForTimeout(100);
  problems.push(...(await movingProperties(page)).map((m) => `task move: ${m}`));

  await rctx.close();
  record("reduced-motion-problems", problems);
  expect(problems).toEqual([]);
});

// ---------- 5. glass over every photo ----------

type Box = { text: string; x: number; y: number; w: number; h: number; color: string; op: number; scope: string };

/**
 * Worst-case contrast of text on glass. The text is hidden, the page is photographed, and the colour of
 * each text box is compared with the pixels behind it. The 5th percentile of those pixels is the number,
 * so a bright speck does not fail a control and a dark band does.
 */
async function contrast(page: Page, scopes: string[]): Promise<Array<{ text: string; ratio: number; scope: string }>> {
  // The last measurement hid the text: let it finish fading back, or its colour is read half way.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => null))));
  const boxes: Box[] = await page.evaluate((scopes) => {
    const out: Box[] = [];
    for (const scope of scopes) {
      for (const root of Array.from(document.querySelectorAll(scope))) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = (n.textContent ?? "").trim();
          const el = n.parentElement;
          if (!text || !el || el.closest(".rm-ghost, [aria-hidden=true], script, style") || el.closest(".dv-sr, .sr-only")) continue;
          if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
          if (el.closest(".rm-frame, .hw-list, .hw-listwrap")) continue; // solid sheets: checked by axe
          let op = 1;
          for (let e: Element | null = el; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
          const range = document.createRange();
          range.selectNodeContents(n);
          const r = range.getBoundingClientRect();
          if (r.width < 2 || r.height < 2 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) continue;
          out.push({ text: text.slice(0, 40), x: r.left, y: r.top, w: r.width, h: r.height, color: getComputedStyle(el).color, op, scope });
        }
      }
    }
    return out;
  }, scopes);
  if (boxes.length === 0) return [];
  const style = await page.addStyleTag({
    content: `*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; } svg { visibility: hidden !important; }`,
  });
  await page.waitForTimeout(400);
  const png = (await page.screenshot()).toString("base64");
  await style.evaluate((e) => (e as Element).remove());
  return page.evaluate(
    async ({ png, boxes }) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const canvas = new OffscreenCanvas(bmp.width, bmp.height);
      const g = canvas.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(bmp, 0, 0);
      const scale = bmp.width / innerWidth;
      const lum = (r: number, gg: number, b: number) => {
        const f = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b);
      };
      const parse = (c: string): [number, number, number, number] | null => {
        const m = /^rgba?\(([^)]+)\)$/.exec(c);
        if (m) {
          const p = m[1]!.split(/[,\s/]+/).filter(Boolean).map(Number);
          return [p[0]!, p[1]!, p[2]!, p[3] ?? 1];
        }
        const s = /^color\(srgb ([^)]+)\)$/.exec(c);
        if (s) {
          const p = s[1]!.split(/[\s/]+/).filter(Boolean).map(Number);
          return [p[0]! * 255, p[1]! * 255, p[2]! * 255, p[3] ?? 1];
        }
        return null;
      };
      const out: Array<{ text: string; ratio: number; scope: string }> = [];
      for (const b of boxes) {
        const fg = parse(b.color);
        if (!fg) continue;
        const a = fg[3] * b.op;
        const x0 = Math.max(0, Math.floor(b.x * scale));
        const y0 = Math.max(0, Math.floor(b.y * scale));
        const w = Math.min(bmp.width - x0, Math.ceil(b.w * scale));
        const h = Math.min(bmp.height - y0, Math.ceil(b.h * scale));
        if (w < 1 || h < 1) continue;
        const d = g.getImageData(x0, y0, w, h).data;
        const ratios: number[] = [];
        for (let i = 0; i < d.length; i += 4) {
          const r = fg[0] * a + d[i]! * (1 - a);
          const gg = fg[1] * a + d[i + 1]! * (1 - a);
          const bl = fg[2] * a + d[i + 2]! * (1 - a);
          const l1 = lum(r, gg, bl);
          const l2 = lum(d[i]!, d[i + 1]!, d[i + 2]!);
          ratios.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
        }
        ratios.sort((p, q) => p - q);
        out.push({ text: b.text, ratio: Math.round(ratios[Math.floor(ratios.length * 0.05)]! * 100) / 100, scope: b.scope });
      }
      return out;
    },
    { png, boxes },
  );
}

const PLATES = ["pro-launch", "onboarding", "eu-billing", "hiring-2", "hiring", "stone", "clay", "walnut", "smoked", "espresso", "charcoal", "black"];

test("glass contrast: text on glass is at least 4.5:1 over all 12 photos, the corridor and the ring", async () => {
  test.setTimeout(limit(420_000));
  const x = world();
  const store = (await e2eStore())!;
  const page = x.page;
  const bad: string[] = [];
  const all: Array<Record<string, unknown>> = [];
  const note = (where: string, rows: Array<{ text: string; ratio: number; scope: string }>) => {
    for (const r of rows) {
      all.push({ where, ...r });
      if (r.ratio < 4.5) bad.push(`${where}: "${r.text}" ${r.ratio}:1 (${r.scope})`);
    }
  };
  const main = (await store.getRoomBySlug(x.seeded.teamId, x.seeded.mainSlug))!;
  const GLASS = [".rs-top", ".rs-bottom", ".lg-pop-shell", ".rm-toast"];
  const originalPlate = main.plate;
  for (const id of PLATES) {
    await store.putRoom({ ...main, plate: `/rooms/plates/${id}.jpg` });
    for (const view of ["decisions", "tasks", "messages"]) {
      await page.goto(`/t/${x.team}/r/${x.seeded.mainSlug}?view=${view}`);
      await settle(page, "room");
      note(`room ${id} ${view}`, await contrast(page, GLASS));
    }
    await page.getByRole("button", { name: /Show who is in this room/ }).click();
    await expect(page.getByRole("dialog", { name: "People in this room" })).toBeVisible();
    await page.waitForTimeout(500);
    note(`room ${id} people popover`, await contrast(page, GLASS));
    await page.keyboard.press("Escape");
    // A toast over the photo: answer the reopen request on D-3 and undo it again.
    if (id === PLATES[0] || id === "black" || id === "charcoal") {
      await page.goto(`/t/${x.team}/r/${x.seeded.mainSlug}?view=decisions&d=D-3`);
      await settle(page, "room");
      const keep = page.getByRole("button", { name: "Keep the decision" });
      if (await keep.count()) {
        await keep.click();
        await expect(page.getByText("You kept the decision.")).toBeVisible();
        await page.waitForTimeout(500);
        note(`room ${id} toast`, await contrast(page, GLASS));
        await page.getByRole("button", { name: "Undo" }).click();
        await expect(page.getByText("You took back your keep.")).toBeVisible();
      }
    }
  }
  await store.putRoom({ ...main, ...(originalPlate ? { plate: originalPlate } : {}) });

  // Hallway: 12 rooms, one per photo, on the corridor. Turn the ring through all of them.
  const rooms = await store.listRooms(x.seeded.teamId);
  const used = new Set(rooms.map((r) => r.plate));
  const spare = PLATES.map((p) => `/rooms/plates/${p}.jpg`);
  let i = 0;
  for (const r of rooms) await store.putRoom({ ...r, plate: spare[i++ % spare.length] });
  while (i < 12) {
    const n = i++;
    await store.putRoom({ id: `rom_plate${n}`, teamId: x.seeded.teamId, name: `Plate ${n + 1}`, slug: `plate-${n + 1}`, plate: spare[n % spare.length], icon: "box" });
    await store.addRoomMember({ roomId: `rom_plate${n}`, personId: (await store.getPersonByEmail(x.email))!.id });
  }
  await page.goto(`/t/${x.team}`);
  await settle(page, "hall");
  await page.locator(".hw-stage").focus();
  const total = (await store.listRooms(x.seeded.teamId)).length;
  for (let n = 0; n < Math.min(total, 12); n++) {
    note(`hallway ring card ${n + 1}`, await contrast(page, [".hw-root"]));
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(900);
  }
  await openChangeLook(page);
  await page.waitForTimeout(500);
  note("hallway change popover", await contrast(page, [".lg-pop-shell"]));
  await page.keyboard.press("Escape");
  void used;

  record("contrast", all);
  expect(bad).toEqual([]);
});

// ---------- 6. no WebGL2 ----------

test("without WebGL2 the main flows work and glass keeps its CSS look", async ({ browser }) => {
  test.setTimeout(limit(240_000));
  const x = world();
  const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: await x.ctx.storageState() });
  await rctx.addInitScript(() => {
    // Test shim: no WebGL, 2D still works.
    for (const proto of [HTMLCanvasElement.prototype, window.OffscreenCanvas?.prototype].filter(Boolean) as Array<{ getContext: (...a: unknown[]) => unknown }>) {
      const orig = proto.getContext;
      proto.getContext = function (this: unknown, kind: unknown, ...rest: unknown[]) {
        return /webgl/i.test(String(kind)) ? null : orig.call(this, kind, ...rest);
      };
    }
  });
  const page = await rctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const main = `/t/${x.team}/r/${x.seeded.mainSlug}`;

  await page.goto(`/t/${x.team}`);
  await settle(page, "hall");
  expect(await page.evaluate(() => document.querySelectorAll("[data-glass-ready]").length)).toBe(0);
  expect(await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"))).toBe(false);
  // Glass hosts keep their own background and border (not transparent): the CSS look is what shows.
  const bare = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-glass-host]"))
      .filter((e) => e.checkVisibility())
      .filter((e) => {
        const cs = getComputedStyle(e);
        const transparent = (c: string) => c === "rgba(0, 0, 0, 0)" || c === "transparent";
        const hasBg = !transparent(cs.backgroundColor) || cs.backgroundImage !== "none";
        const hasEdge = cs.boxShadow !== "none" || (parseFloat(cs.borderTopWidth) > 0 && !transparent(cs.borderTopColor));
        // Plain text controls (a quiet row of tabs) may have neither; a pill, field or group must.
        return !hasBg && !hasEdge;
      })
      .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(/\s+/).slice(0, 3).join(".")} "${(e.textContent ?? "").trim().slice(0, 24)}"`),
  );
  expect(bare, "glass hosts that lost their CSS look without WebGL2").toEqual([]);
  await page.getByRole("button", { name: "List view" }).click();
  await expect(page.getByRole("list", { name: "All rooms" }).getByRole("link").first()).toBeVisible();
  await page.getByRole("button", { name: "Ring view" }).click();
  await page.getByRole("button", { name: /^Enter room/ }).click();
  await expect(page).toHaveURL(/\/r\//);

  await page.goto(`${main}?view=decisions`);
  await settle(page, "room");
  await page.locator('[data-item-ref="D-2"] button').click();
  await page.getByRole("button", { name: "Change" }).click(); // the seed has Maya agreeing already
  await page.getByRole("button", { name: "I have a concern" }).click();
  await expect(page.getByText("You have a concern")).toBeVisible();
  await page.getByRole("radio", { name: /^Tasks/ }).click();
  await expect(page.getByRole("heading", { name: "Tasks", level: 2 })).toBeVisible();
  await page.getByRole("radio", { name: /^Messages/ }).click();
  const box = page.getByRole("textbox", { name: "Write to the room" });
  await box.fill("Posted without WebGL");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.locator(".mv-row").last()).toContainText("Posted without WebGL");
  await page.getByRole("button", { name: /Show who is in this room/ }).click();
  await expect(page.getByRole("dialog", { name: "People in this room" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page.getByRole("dialog", { name: "Filter and jump" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto(await consentUrl(page));
  await expect(page.getByRole("button", { name: "Allow" })).toBeVisible();
  await page.goto(`/t/${x.team}/connect`);
  await expect(page.getByRole("heading", { name: "Connect your AI in 3 steps" })).toBeVisible();

  expect(await page.evaluate(() => document.querySelectorAll("[data-glass-ready]").length)).toBe(0);
  expect(errors).toEqual([]);
  await rctx.close();
});
