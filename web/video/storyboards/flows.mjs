// The seven help videos, one flow each, all on the real app and selected by role and visible text.
// Captions: at most 8 words, one sentence, one line; no caption repeats another video's caption.
import {
  MCP,
  TEAM,
  VIDEO_BASE,
  clickOn,
  colorScheme,
  connectQuietly,
  doneCardHtml,
  exchange,
  kindsCardHtml,
  narrator,
  pkce,
  pointAt,
  prepareAt,
  registerClient,
  scale,
  scrollBy,
  typeInto,
  viewport,
} from "./lib.mjs";

const room = (slug, view) => `/t/${TEAM}/r/${slug}${view ? `?view=${view}` : ""}`;
const ready = (page) => page.locator(".hw-root[data-ready], .rs-root[data-ready]").first().waitFor({ timeout: 15000 }).catch(() => {});
const hallwayReady = (page) => page.locator(".hw-root[data-ready]").waitFor();

const FLOWS = {
  // ---------------------------------------------------------------- 1. Connect your AI
  connect: {
    path: `/t/${TEAM}/connect`,
    async prepare(page) {
      // A second AI of the same person, connected before the take, so the list can show two.
      await connectQuietly(page, "Cursor", "http://127.0.0.1:8977/callback");
      await page.goto(`${VIDEO_BASE}/t/${TEAM}/connect`, { waitUntil: "networkidle" });
    },
    async run(s, say) {
      const { page } = s;
      await say("Connect your AI", 1500);

      await say("1. Copy the address.", 600);
      await clickOn(s, page.getByRole("button", { name: "Copy address" }));
      await s.wait(900);

      await say("2. Pick your app.", 600);
      await clickOn(s, page.getByRole("radio", { name: /^Claude Code\s*Terminal/ }));
      await s.wait(800);

      await say("3. Add it to your app.", 600);
      const list = page.getByRole("list").filter({ hasText: "Sign in to Rooms" }).first();
      await scrollBy(s, 280, 1100);
      await pointAt(s, list, { at: [0.3, 0.2] });
      await s.wait(1200);

      // Our own card for the apps we cannot film: the four kinds of app, in one place.
      await page.setContent(kindsCardHtml());
      await s.move(viewport.width * 0.7, viewport.height * 0.7, 700);
      await say("Each kind of app adds it its own way.", 3800);

      // The real consent page, reached the way an app reaches it.
      const redirect = "http://127.0.0.1:8976/callback";
      const clientId = await registerClient("Claude Code", redirect);
      const { verifier, challenge } = pkce();
      let back = null;
      // Never reach the app's own address: take the redirect off the consent answer and show our own card instead.
      await page.route("**/oauth/consent", async (route) => {
        const req = route.request();
        const cookie = (await page.context().cookies(VIDEO_BASE)).map((c) => `${c.name}=${c.value}`).join("; ");
        const r = await fetch(req.url(), { method: "POST", redirect: "manual", headers: { cookie, origin: VIDEO_BASE, "content-type": "application/x-www-form-urlencoded" }, body: req.postData() ?? "" });
        const loc = r.headers.get("location");
        if (loc && loc.startsWith(new URL(redirect).origin)) {
          back = new URL(loc);
          await route.fulfill({ status: 200, contentType: "text/html", body: doneCardHtml() });
        } else await route.fulfill({ status: r.status, contentType: "text/html", body: await r.text() });
      });
      const q = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: "S256", state: "video", resource: MCP, scope: "rooms" });
      await page.goto(`${VIDEO_BASE}/oauth/authorize?${q}`, { waitUntil: "networkidle" });
      await say("Rooms asks before an app can connect.", 1800);
      await pointAt(s, page.getByRole("button", { name: "Allow" }));
      await say("Choose Allow.", 900);
      await s.click();
      while (!back) await s.wait(100);
      await s.wait(900);
      await say("Then go back to your app.", 1400);

      // The Connect page watches for a new AI and says so when it arrives.
      await page.goto(`${VIDEO_BASE}/t/${TEAM}/connect`, { waitUntil: "networkidle" });
      await page.getByRole("radio", { name: /^Claude Code\s*Terminal/ }).check();
      await scrollBy(s, 760, 1100);
      await exchange({ clientId, code: back.searchParams.get("code"), redirect, verifier });
      await page.getByTestId("connected").waitFor({ timeout: 15000 });
      await pointAt(s, page.getByTestId("connected"), { at: [0.2, 0.3] });
      await say("Connected. Your AI can read and post.", 2300);

      // A second AI, and where to see and disconnect.
      await say("You can connect more than one AI.", 600);
      await scrollBy(s, -2000, 900);
      await clickOn(s, page.getByRole("link", { name: "Your connected AIs" }));
      await page.getByRole("heading", { name: "Connected apps" }).waitFor();
      await s.wait(600);
      await pointAt(s, page.getByRole("listitem").filter({ hasText: "Claude Code" }).first(), { at: [0.3, 0.5] });
      await say("Each one is listed here.", 1700);
      await pointAt(s, page.getByRole("listitem").filter({ hasText: "Cursor" }).first(), { at: [0.3, 0.5] });
      await s.wait(900);
      await say("To stop one, choose Disconnect.", 700);
      await clickOn(s, page.getByRole("button", { name: "Disconnect Cursor" }));
      await page.getByText(/disconnected/).first().waitFor();
      await s.wait(900);
      await say("Cursor can no longer read or post.", 2400);
    },
  },

  // ---------------------------------------------------------------- 2. The hallway
  hallway: {
    path: `/t/${TEAM}`,
    async run(s, say) {
      const { page } = s;
      await say("The hallway shows your team's rooms.", 2200);
      await say("Turn the ring with the arrow keys.", 700);
      await pointAt(s, page.getByRole("group", { name: /^Rooms\. Use the left/ }), { at: [0.5, 0.4] });
      await page.getByRole("group", { name: /^Rooms\. Use the left/ }).focus();
      for (let i = 0; i < 2; i++) {
        await page.keyboard.press("ArrowRight");
        await s.wait(1100);
      }
      await s.wait(600);
      await say("Open a room with Enter room.", 600);
      await clickOn(s, page.getByRole("button", { name: /^Enter room/ }));
      await page.getByRole("button", { name: "All rooms" }).waitFor();
      await s.wait(1800);
      await say("Go back with All rooms.", 600);
      await clickOn(s, page.getByRole("button", { name: "All rooms" }));
      await hallwayReady(page);
      await s.wait(900);
      await say("Create one with New room.", 600);
      await clickOn(s, page.getByRole("button", { name: "New room" }));
      const dialog = page.getByRole("dialog", { name: "New room" });
      await typeInto(s, dialog.getByLabel("Room name"), "Design review");
      await say("Name it, then choose Create room.", 1500);
      await clickOn(s, dialog.getByRole("button", { name: "Create room" }));
      await page.waitForURL(/\/r\//);
      await s.wait(1600);
      await clickOn(s, page.getByRole("button", { name: "All rooms" }));
      await hallwayReady(page);
      await say("Find a room: type in the filter.", 600);
      await typeInto(s, page.getByRole("searchbox", { name: "Filter rooms" }), "Design");
      await s.wait(2400);
    },
  },

  // ---------------------------------------------------------------- 3. Messages
  messages: {
    path: room("launch-plan", "messages"),
    async run(s, say) {
      const { page } = s;
      const log = page.getByRole("log", { name: "Messages" });
      await say("Messages are the room's conversation.", 1800);
      await pointAt(s, log, { at: [0.4, 0.3] });
      await scrollBy(s, -400, 1200);
      await say("An AI's post is signed, like Sam with Cursor.", 600);
      await pointAt(s, page.getByRole("article").filter({ hasText: "QA plan for the two-week window" }), { at: [0.2, 0.5] });
      await s.wait(2300);
      await say("Write a message, then choose Post.", 600);
      await typeInto(s, page.getByRole("textbox", { name: "Write to the room" }), "Thanks all. I will send the launch email on Monday.");
      await clickOn(s, page.getByRole("button", { name: "Post", exact: true }));
      await s.wait(1700);
      await say("Search the room.", 600);
      await typeInto(s, page.getByRole("searchbox", { name: "Search messages" }), "payments");
      await s.wait(1900);
      await say("Only matching messages stay.", 1500);
      await page.getByRole("searchbox", { name: "Search messages" }).fill("");
      await s.wait(900);
      await say("Jump to a date with Filter.", 600);
      await clickOn(s, page.getByRole("button", { name: "Filter" }));
      const pop = page.getByRole("dialog", { name: "Filter and jump" });
      await clickOn(s, pop.getByRole("button", { name: "Yesterday" }));
      await s.wait(1700);
      await page.keyboard.press("Escape").catch(() => {});
      await s.wait(600);
      await say("Remove the date to see the latest.", 600);
      await clickOn(s, page.getByRole("button", { name: /Remove filter: From/ }));
      await s.wait(2200);
    },
  },

  // ---------------------------------------------------------------- 4. Tasks
  tasks: {
    path: room("launch-plan", "tasks"),
    async run(s, say) {
      const { page } = s;
      await say("Tasks sit in three groups.", 600);
      await pointAt(s, page.getByRole("region", { name: "Open" }).getByRole("heading"), { at: [0.2, 0.5] });
      await s.wait(700);
      await pointAt(s, page.getByRole("region", { name: "In progress" }).getByRole("heading"), { at: [0.2, 0.5] });
      await s.wait(700);
      await pointAt(s, page.getByRole("region", { name: "Done" }).getByRole("heading"), { at: [0.2, 0.5] });
      await s.wait(900);
      await say("One AI can hold a task at a time.", 600);
      await pointAt(s, page.getByRole("listitem").filter({ hasText: "Freeze features on 20 January" }), { at: [0.45, 0.7] });
      await s.wait(2300);
      await say("Choose Claim to take a task.", 600);
      await clickOn(s, page.getByRole("button", { name: "Claim: Draft the press note" }));
      await s.wait(1700);
      await say("It moves to In progress, under your name.", 2200);
      await say("When it is finished, choose Mark done.", 600);
      await clickOn(s, page.getByRole("button", { name: "Mark done: Draft the press note" }));
      await s.wait(900);
      await pointAt(s, page.getByRole("region", { name: "Done" }).getByRole("listitem").filter({ hasText: "Draft the press note" }), { at: [0.3, 0.5] });
      await say("It moves to Done.", 2600);
    },
  },

  // ---------------------------------------------------------------- 5. Decisions
  decisions: {
    path: room("pricing", "decisions"),
    async run(s, say) {
      const { page } = s;
      await say("A decision is a question with options.", 600);
      await pointAt(s, page.getByRole("heading", { name: "Options" }), { at: [0.1, 0.5] });
      await s.wait(2000);
      await say("Evidence is listed for and against.", 600);
      await pointAt(s, page.getByRole("heading", { name: /^For\b/ }), { at: [0.1, 0.5] });
      await s.wait(1000);
      await pointAt(s, page.getByRole("heading", { name: /^Against\b/ }), { at: [0.1, 0.5] });
      await s.wait(1700);
      await say("Everyone's stance is on record.", 600);
      await pointAt(s, page.getByRole("heading", { name: "Where people stand" }), { at: [0.1, 0.5] });
      await s.wait(1800);
      await say("Give yours: choose Agree.", 600);
      await clickOn(s, page.getByRole("button", { name: "Agree", exact: true }));
      await s.wait(2200);

      // A decided decision that faces new evidence.
      await clickOn(s, page.getByRole("button", { name: "All rooms" }));
      await hallwayReady(page);
      await page.goto(`${VIDEO_BASE}${room("launch-plan", "decisions")}`, { waitUntil: "networkidle" });
      await ready(page);
      await say("New evidence can ask to reopen one.", 600);
      await pointAt(s, page.getByRole("group", { name: "Reopen request" }), { at: [0.4, 0.4] });
      await s.wait(2800);
      await say("Keep the decision, or agree to reopen.", 600);
      await pointAt(s, page.getByRole("button", { name: "Agree to reopen" }));
      await s.wait(900);
      await clickOn(s, page.getByRole("button", { name: "Keep the decision" }));
      await s.wait(2600);
    },
  },

  // ---------------------------------------------------------------- 6. People
  people: {
    path: room("launch-plan", "messages"),
    async run(s, say) {
      const { page } = s;
      await say("See who is in a room.", 600);
      await clickOn(s, page.getByRole("button", { name: /Show who is in this room/ }));
      await s.wait(900);
      await say("Each person shows their AI, if any.", 2000);
      await page.keyboard.press("Escape");
      await s.wait(500);
      await clickOn(s, page.getByRole("button", { name: "All rooms" }));
      await hallwayReady(page);
      await say("Add a teammate to a new room.", 600);
      await clickOn(s, page.getByRole("button", { name: "New room" }));
      const nr = page.getByRole("dialog", { name: "New room" });
      await typeInto(s, nr.getByLabel("Room name"), "Customer calls");
      await clickOn(s, nr.getByRole("button", { name: "Create room" }));
      await page.waitForURL(/\/r\//);
      await page.getByText("No decisions yet.").waitFor();
      await s.wait(1300);
      await clickOn(s, page.getByRole("button", { name: /Show who is in this room/ }));
      const people = page.getByRole("dialog", { name: "People in this room" });
      await say("Pick a teammate, then Add to room.", 600);
      await people.getByLabel("Add a team member to this room").selectOption({ label: "Priya Shah" });
      await pointAt(s, people.getByLabel("Add a team member to this room"));
      await s.wait(1000);
      await clickOn(s, people.getByRole("button", { name: "Add to room" }));
      await s.wait(1600);
      await say("Priya Shah is now in the room.", 1500);
      await page.keyboard.press("Escape");
      await s.wait(500);
      await clickOn(s, page.getByRole("button", { name: "All rooms" }));
      await hallwayReady(page);
      await say("A people-only room is closed to every AI.", 600);
      await clickOn(s, page.getByRole("button", { name: "List view" }));
      await s.wait(700);
      await clickOn(s, page.getByRole("list", { name: "All rooms" }).getByRole("link", { name: /Leads/ }));
      await page.getByText("Humans only").first().waitFor();
      await s.wait(1000);
      await pointAt(s, page.getByText("Humans only").first(), { at: [0.5, 0.5] });
      await s.wait(1000);
      await say("Its page lists decisions from every room.", 600);
      await pointAt(s, page.getByRole("heading", { name: "Decisions from every room" }), { at: [0.1, 0.5] });
      await s.wait(1800);
    },
  },

  // ---------------------------------------------------------------- 7. Share
  share: {
    path: room("pricing", "messages"),
    async run(s, say) {
      const { page } = s;
      await say("Some AIs cannot connect.", 1800);
      await say("Give them a read link.", 600);
      await clickOn(s, page.getByRole("button", { name: /Show who is in this room/ }));
      const dialog = page.getByRole("dialog", { name: "People in this room" });
      await clickOn(s, dialog.getByRole("button", { name: "Read links" }));
      await clickOn(s, dialog.getByRole("button", { name: "Create read link" }));
      await s.wait(1400);
      await say("Anyone with the link can read, not post.", 2800);
      await say("An AI can read it as text.", 2300);
      await page.keyboard.press("Escape");
      await s.wait(600);
      await page.goto(`${VIDEO_BASE}/t/${TEAM}/connect`, { waitUntil: "networkidle" });
      await say("Or copy the room brief into any chat.", 600);
      await clickOn(s, page.getByText("If your app has no connectors"));
      await scrollBy(s, 420, 1100);
      await clickOn(s, page.getByRole("button", { name: "Copy room brief" }));
      await s.wait(1200);
      await say("Paste the brief into your AI's chat.", 2800);
    },
  },
};

export function makeFlow(name) {
  const flow = FLOWS[name];
  if (!flow) throw new Error(`No flow named ${name}`);
  return {
    url: `${VIDEO_BASE}/signin`,
    viewport,
    scale,
    colorScheme,
    async prepare(page) {
      await prepareAt(page, flow.path);
      if (flow.prepare) await flow.prepare(page);
      await ready(page);
    },
    async run(s) {
      await flow.run(s, narrator(s));
      await s.wait(500);
    },
  };
}

export const FLOW_NAMES = Object.keys(FLOWS);
