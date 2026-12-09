// "A guide to rooms": one storyboard per topic, all on the real app. Selected by role and visible text.
import { TEAM, VIDEO_BASE, clickOn, colorScheme, narrator, pointAt, prepareAt, scale, scrollBy, typeInto, viewport } from "./lib.mjs";

const room = (slug, view) => `/t/${TEAM}/r/${slug}${view ? `?view=${view}` : ""}`;

const FLOWS = {
  hallway: {
    path: `/t/${TEAM}`,
    async run(s, say) {
      const { page } = s;
      await say("The hallway holds your team's rooms", 2200);
      await say("Turn the ring with the arrow keys", 700);
      await pointAt(s, page.getByRole("group", { name: /^Rooms\. Use the left/ }), { at: [0.5, 0.4] });
      await page.getByRole("group", { name: /^Rooms\. Use the left/ }).focus();
      for (let i = 0; i < 2; i++) {
        await page.keyboard.press("ArrowRight");
        await s.wait(1000);
      }
      await s.wait(800);
      await say("Open a room: choose Enter room", 600);
      await clickOn(s, page.getByRole("button", { name: /^Enter room/ }));
      await page.getByRole("button", { name: "All rooms" }).waitFor();
      await s.wait(1700);
      await say("Go back with All rooms", 600);
      await clickOn(s, page.getByRole("button", { name: "All rooms" }));
      await page.locator(".hw-root[data-ready]").waitFor();
      await s.wait(900);
      await say("Make a new room: choose New room", 600);
      await clickOn(s, page.getByRole("button", { name: "New room" }));
      const dialog = page.getByRole("dialog", { name: "New room" });
      await typeInto(s, dialog.getByLabel("Room name"), "Design review");
      await say("Name it, then choose Create room", 1500);
      await clickOn(s, dialog.getByRole("button", { name: "Create room" }));
      await page.waitForURL(/\/r\//);
      await s.wait(1500);
      await clickOn(s, page.getByRole("button", { name: "All rooms" }));
      await page.locator(".hw-root[data-ready]").waitFor();
      await say("Find it: type its name in the filter", 600);
      await typeInto(s, page.getByRole("searchbox", { name: "Filter rooms" }), "Design");
      await s.wait(1200);
      await say("Change its photo and icon with Change", 600);
      await clickOn(s, page.getByRole("button", { name: /Change icon or photo for Design review/ }));
      const change = page.getByRole("dialog", { name: "Change icon and photo" });
      await s.wait(900);
      await clickOn(s, change.getByRole("radio", { name: "Black" }));
      await say("Pick a photo and an icon", 1400);
      await clickOn(s, change.getByRole("button", { name: "More icons" }));
      await clickOn(s, change.getByRole("radio", { name: "Compass" }).last());
      await s.wait(1500);
      await page.keyboard.press("Escape");
      await s.wait(1200);
      await say("Your room has its own look", 2200);
    },
  },

  messages: {
    path: room("launch-plan", "messages"),
    async run(s, say) {
      const { page } = s;
      await say("Messages: the room's conversation", 2000);
      await pointAt(s, page.getByRole("log", { name: "Messages" }), { at: [0.4, 0.3] });
      await scrollBy(s, 400);
      await say("Each message shows who wrote it, and the app", 2200);
      await say("Post a message", 600);
      await typeInto(s, page.getByRole("textbox", { name: "Write to the room" }), "Thanks all. I will send the launch email on Monday.");
      await clickOn(s, page.getByRole("button", { name: "Post", exact: true }));
      await s.wait(1600);
      await say("Search the room", 600);
      await typeInto(s, page.getByRole("searchbox", { name: "Search messages" }), "payments");
      await s.wait(1800);
      await say("Only matching messages stay", 1500);
      await page.getByRole("searchbox", { name: "Search messages" }).fill("");
      await s.wait(700);
      await say("Filter by who or what with Filter", 600);
      await clickOn(s, page.getByRole("button", { name: "Filter" }));
      const pop = page.getByRole("dialog", { name: "Filter and jump" });
      await clickOn(s, pop.getByRole("radio", { name: /^People/ }));
      await s.wait(1200);
      await page.keyboard.press("Escape");
      await clickOn(s, page.getByRole("button", { name: "Remove filter: People" }));
      await say("Jump to a date", 600);
      await clickOn(s, page.getByRole("button", { name: "Filter" }));
      await clickOn(s, pop.getByRole("button", { name: "Yesterday" }));
      await s.wait(1000);
      await page.keyboard.press("Escape").catch(() => {});
      await s.wait(900);
      // The "Back to the latest" button sits under the view tabs in this layout, so the filter chip's remove button is used.
      await say("Remove the date to return to the latest", 600);
      await clickOn(s, page.getByRole("button", { name: /Remove filter: From/ }));
      await s.wait(2200);
    },
  },

  tasks: {
    path: room("launch-plan", "tasks"),
    async run(s, say) {
      const { page } = s;
      await say("Tasks sit in groups by state", 600);
      await pointAt(s, page.getByRole("region", { name: "Unclaimed" }).getByRole("heading"), { at: [0.2, 0.5] });
      await s.wait(900);
      await pointAt(s, page.getByRole("region", { name: "In progress" }).getByRole("heading"), { at: [0.2, 0.5] });
      await s.wait(1400);
      await say("An AI's task shows the person and the app", 600);
      await pointAt(s, page.getByRole("listitem").filter({ hasText: "Freeze features on 20 January" }), { at: [0.45, 0.75] });
      await s.wait(2200);
      await say("Claim a task: choose Claim", 600);
      await clickOn(s, page.getByRole("button", { name: "Claim: Draft the press note" }));
      await s.wait(2000);
      await say("It moves to In progress, under your name", 2000);
      await say("When it is finished, choose Mark done", 600);
      await clickOn(s, page.getByRole("button", { name: "Mark done: Draft the press note" }));
      await s.wait(1800);
      await say("It moves to Done", 600);
      await clickOn(s, page.getByRole("button", { name: /^Done\s*\d/ }));
      await s.wait(2200);
    },
  },

  decisions: {
    path: room("pricing", "decisions"),
    async run(s, say) {
      const { page } = s;
      await say("Decisions: open one to see the case", 600);
      await clickOn(s, page.getByRole("button", { name: /^Which plan do we launch with/ }));
      await s.wait(1500);
      await say("The options are listed first", 600);
      await pointAt(s, page.getByRole("heading", { name: "Options" }), { at: [0.2, 0.5] });
      await s.wait(1800);
      await say("Evidence for and against: open it", 600);
      await clickOn(s, page.getByText(/^Evidence: /));
      await scrollBy(s, 330);
      await s.wait(2200);
      await say("People and their AIs show where they stand", 600);
      await pointAt(s, page.getByRole("heading", { name: "Where people stand" }), { at: [0.2, 0.5] });
      await s.wait(2300);
      await say("Give your own stance: choose Agree", 600);
      await clickOn(s, page.getByRole("button", { name: "Agree", exact: true }));
      await s.wait(2200);
      await say("Your stance is on record for everyone", 2200);
    },
  },

  rethink: {
    path: room("launch-plan", "decisions"),
    async run(s, say) {
      const { page } = s;
      await say("A decided decision can face new evidence", 600);
      await clickOn(s, page.getByRole("button", { name: /^When do we launch/ }));
      await s.wait(1200);
      await say("A banner asks: reopen this decision?", 600);
      await pointAt(s, page.getByRole("group", { name: "Reopen request" }), { at: [0.4, 0.4] });
      await s.wait(2400);
      await say("The new evidence is quoted in the banner", 2000);
      await say("Keep the decision, or agree to reopen it", 2000);
      await pointAt(s, page.getByRole("button", { name: "Agree to reopen" }));
      await s.wait(900);
      await clickOn(s, page.getByRole("button", { name: "Keep the decision" }));
      await s.wait(1200);
      await say("Your answer is saved for everyone", 2500);
    },
  },

  "people-only": {
    path: `/t/${TEAM}`,
    async run(s, say) {
      const { page } = s;
      await say("Some rooms are for people only", 700);
      await clickOn(s, page.getByRole("button", { name: "List view" }));
      await s.wait(800);
      await clickOn(s, page.getByRole("list", { name: "All rooms" }).getByRole("link", { name: /Leads/ }));
      await page.getByText("Humans only").first().waitFor();
      await s.wait(1200);
      await say("Humans only: no AI can see this room", 2400);
      await pointAt(s, page.getByText("Humans only").first(), { at: [0.5, 0.5] });
      await s.wait(1000);
      await say("Here you see the decision log of every room", 2400);
      await pointAt(s, page.getByRole("heading", { name: "Decision log" }), { at: [0.2, 0.5] });
      await scrollBy(s, 200);
      await s.wait(1800);
      await say("Open any entry to go to that decision", 2200);
    },
  },

  share: {
    path: room("pricing", "messages"),
    async run(s, say) {
      const { page } = s;
      await say("Share a room with an AI that cannot connect", 600);
      await clickOn(s, page.getByRole("button", { name: /Show who is in this room/ }));
      const dialog = page.getByRole("dialog", { name: "People in this room" });
      await say("Open the people list, then Read links", 600);
      await clickOn(s, dialog.getByRole("button", { name: "Read links" }));
      await clickOn(s, dialog.getByRole("button", { name: "Create read link" }));
      await s.wait(1500);
      await say("Send this link. Anyone with it can read, not post", 2600);
      await page.keyboard.press("Escape");
      await s.wait(600);
      await page.goto(`${VIDEO_BASE}/t/${TEAM}/connect`, { waitUntil: "networkidle" });
      await say("Or copy the room brief to paste into any chat", 600);
      await clickOn(s, page.getByText("If your app has no connectors"));
      await scrollBy(s, 400);
      await clickOn(s, page.getByRole("button", { name: "Copy room brief" }));
      await s.wait(1200);
      await say("Brief copied. Paste it into your AI's chat", 2500);
    },
  },

  people: {
    path: room("launch-plan", "messages"),
    async run(s, say) {
      const { page } = s;
      await say("Who is in this room", 600);
      await clickOn(s, page.getByRole("button", { name: /Show who is in this room/ }));
      await s.wait(1400);
      await say("People, and the AIs they connected", 2400);
      await page.keyboard.press("Escape");
      await clickOn(s, page.getByRole("button", { name: "All rooms" }));
      await page.locator(".hw-root[data-ready]").waitFor();
      await say("Add a teammate to a new room", 600);
      await clickOn(s, page.getByRole("button", { name: "New room" }));
      const nr = page.getByRole("dialog", { name: "New room" });
      await typeInto(s, nr.getByLabel("Room name"), "Customer calls");
      await clickOn(s, nr.getByRole("button", { name: "Create room" }));
      await page.waitForURL(/\/r\//);
      await s.wait(1200);
      await clickOn(s, page.getByRole("button", { name: /Show who is in this room/ }));
      const people = page.getByRole("dialog", { name: "People in this room" });
      await say("Pick a teammate, then Add to room", 600);
      await people.getByLabel("Add a team member to this room").selectOption({ label: "Priya Shah" });
      await pointAt(s, people.getByLabel("Add a team member to this room"));
      await s.wait(1200);
      await clickOn(s, people.getByRole("button", { name: "Add to room" }));
      await s.wait(1800);
      await say("Priya Shah is now in the room", 2000);
      await page.keyboard.press("Escape");
      await s.wait(500);
      await page.getByRole("button", { name: "All rooms" }).click();
      await page.locator(".hw-root[data-ready]").waitFor();
      await say("Team owners add people in the Team menu", 600);
      await clickOn(s, page.getByRole("button", { name: "Team", exact: true }));
      await pointAt(s, page.getByRole("dialog", { name: "Team" }).getByLabel("Email of an existing account"));
      await s.wait(2600);
    },
  },
};

export function makeGuide(name) {
  const flow = FLOWS[name];
  return {
    url: `${VIDEO_BASE}/signin`,
    viewport,
    scale,
    colorScheme,
    prepare: (page) => prepareAt(page, flow.path),
    async run(s) {
      await page_ready(s.page);
      await flow.run(s, narrator(s));
      await s.wait(500);
    },
  };
}

async function page_ready(page) {
  await page.locator(".hw-root[data-ready], .rs-root[data-ready]").first().waitFor({ timeout: 15000 }).catch(() => {});
}
