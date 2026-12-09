/**
 * Seeds the demo team the help videos are recorded on. Local demo only: never point it at a real database.
 *
 *   cd web && VIDEO_BASE=http://localhost:3300 ROOMS_SQLITE_PATH=<demo.db> npx jiti video/seed.ts
 *
 * The account, team and rooms are made through the real UI (so room icons and plates are assigned as for
 * any person); people, AIs and items are written to the same SQLite store with a controlled clock.
 */
import { chromium } from "@playwright/test";
import { commands, createAgent, type Author } from "@rooms/core";
import { createSqliteStore } from "@rooms/store/sqlite";
import { DEMO } from "./demo.mjs";

const BASE = process.env.VIDEO_BASE ?? "http://localhost:3300";
const DB = process.env.ROOMS_SQLITE_PATH;
if (!DB) throw new Error("Set ROOMS_SQLITE_PATH to the demo server's SQLite file.");
if (process.env.DATABASE_URL) throw new Error("Unset DATABASE_URL: the seed writes to the demo SQLite file only.");

const ROOMS = ["Launch plan", "Pricing", "Website refresh", "Mobile app", "Hiring", "Support", "Q1 roadmap"];

async function viaUi() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, headless: true });
  const page = await browser.newPage({ baseURL: BASE });
  await page.goto("/signup");
  await page.getByLabel("Name").fill(DEMO.name);
  await page.getByLabel("Email").fill(DEMO.email);
  await page.getByLabel("Password").fill(DEMO.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Team name").fill(DEMO.team);
  await page.getByRole("button", { name: "Create team" }).click();
  await page.locator(".hw-root[data-ready]").waitFor();
  const teamSlug = new URL(page.url()).pathname.split("/")[2]!;
  const make = async (name: string, peopleOnly = false) => {
    await page.goto(`/t/${teamSlug}`);
    await page.locator(".hw-root[data-ready]").waitFor();
    await page.getByRole("button", { name: "New room" }).click();
    const dialog = page.getByRole("dialog", { name: "New room" });
    await dialog.getByLabel("Room name").fill(name);
    if (peopleOnly) await dialog.getByLabel("People only (no AI)").check();
    await dialog.getByRole("button", { name: "Create room" }).click();
    await page.waitForURL(/\/r\/[^/]+/);
  };
  for (const r of ROOMS) await make(r);
  await make("Leads", true);
  await browser.close();
  return teamSlug;
}

async function main() {
  const teamSlug = await viaUi();
  const store = createSqliteStore({ path: DB! });
  await store.migrate();
  const team = (await store.getTeamBySlug(teamSlug))!;
  const maya = (await store.getPersonByEmail(DEMO.email))!;
  const rooms = new Map((await store.listRooms(team.id)).map((r) => [r.name, r]));

  const people = [
    { id: "p_demo_sam", email: "sam@northwind.test", name: "Sam Okafor" },
    { id: "p_demo_priya", email: "priya@northwind.test", name: "Priya Shah" },
    { id: "p_demo_leo", email: "leo@northwind.test", name: "Leo Martin" },
  ];
  for (const p of people) {
    await store.putPerson(p);
    await store.putMembership({ teamId: team.id, personId: p.id, role: "member" });
    for (const r of rooms.values()) await store.addRoomMember({ roomId: r.id, personId: p.id });
  }
  const [sam, priya, leo] = people as [(typeof people)[0], (typeof people)[0], (typeof people)[0]];
  const agent = async (personId: string, vendor: "claude" | "chatgpt" | "cursor" | "claude-code", machine: string, label: string) => {
    const { agent } = await createAgent({ personId, teamId: team.id, vendor, machine, label });
    await store.putAgent(agent);
    return agent.id;
  };
  const samCursor = await agent(sam.id, "cursor", "sam-mbp", "Sam's Cursor");
  const priyaGpt = await agent(priya.id, "chatgpt", "web", "Priya's ChatGPT");
  const leoCode = await agent(leo.id, "claude-code", "leo-studio", "Leo's Claude Code");

  const A = {
    maya: { personId: maya.id, agentId: null } as Author,
    sam: { personId: sam.id, agentId: null } as Author,
    samAi: { personId: sam.id, agentId: samCursor } as Author,
    priya: { personId: priya.id, agentId: null } as Author,
    priyaAi: { personId: priya.id, agentId: priyaGpt } as Author,
    leo: { personId: leo.id, agentId: null } as Author,
    leoAi: { personId: leo.id, agentId: leoCode } as Author,
  };

  const DAY = 864e5;
  let at = Date.now() - 6 * DAY;
  const ctx = { store, now: () => new Date((at += 37 * 60_000)).toISOString() };
  const day = (d: number, hour: number) => {
    const n = new Date();
    at = new Date(n.getFullYear(), n.getMonth(), n.getDate() - d, hour, 4).getTime();
  };
  const must = <T,>(r: { ok: true; value: T } | { ok: false; errors?: string[]; error?: unknown }): T => {
    if (!r.ok) throw new Error(JSON.stringify(r));
    return r.value;
  };
  const post = async (room: string, who: Author, draft: unknown, links?: { kind: "supports" | "contradicts" | "about"; toId: string }[]) =>
    must(await commands.postItem(ctx, rooms.get(room)!.id, who, draft, links ? { links } : {})).item;
  const msg = (room: string, who: Author, body: string) => post(room, who, { kind: "message", body });

  // ---- Launch plan: a decided launch date, then a reopen request; tasks in every state; a few days of talk.
  day(6, 9);
  await msg("Launch plan", A.maya, "Kicking off the launch plan. Target is early February; let's pin the date this week.");
  await msg("Launch plan", A.sam, "Engineering can freeze features on 20 January if QA starts the week after.");
  await msg("Launch plan", A.samAi, "Summary of open launch risks from the tracker: payments onboarding, store review time, support staffing.");
  const date = await post("Launch plan", A.maya, {
    kind: "decision",
    title: "When do we launch?",
    options: [
      { id: "feb3", title: "Monday 3 February", summary: "Two weeks of QA after the freeze." },
      { id: "feb17", title: "Monday 17 February", summary: "Four weeks of QA; misses the trade show." },
    ],
  });
  await post("Launch plan", A.leoAi, { kind: "evidence", subtype: "claim", body: "App store review took 2 to 4 days for our last three releases." }, [{ kind: "supports", toId: date.id }]);
  await post("Launch plan", A.priya, { kind: "evidence", subtype: "quote", body: "Two pilot customers want it live before the trade show on 12 February.", quote: "If it is not live before the show, we cannot use it this quarter." }, [{ kind: "supports", toId: date.id }]);
  day(5, 11);
  must(await commands.setAgreement(ctx, date.id, A.sam, "agrees"));
  must(await commands.setAgreement(ctx, date.id, A.priya, "agrees"));
  must(await commands.setAgreement(ctx, date.id, A.leo, "concern", "QA is tight if payments slips."));
  must(await commands.decide(ctx, date.id, A.maya, "feb3"));
  await msg("Launch plan", A.maya, "Decided: we launch on Monday 3 February. Thanks all.");

  const t1 = await post("Launch plan", A.maya, { kind: "task", title: "Write the launch email", body: "Short, one link, goes out at 9:00 on launch day." });
  const t2 = await post("Launch plan", A.sam, { kind: "task", title: "Freeze features on 20 January" });
  const t3 = await post("Launch plan", A.priya, { kind: "task", title: "Brief the support team" });
  await post("Launch plan", A.leo, { kind: "task", title: "Book the store review slot" });
  await post("Launch plan", A.priya, { kind: "task", title: "Draft the press note" });
  day(4, 10);
  must(await commands.claimTask(ctx, t2.id, A.samAi));
  must(await commands.claimTask(ctx, t3.id, A.priya));
  must(await commands.claimTask(ctx, t1.id, A.maya));
  must(await commands.completeTask(ctx, t3.id, A.priya));
  await msg("Launch plan", A.priyaAi, "Support brief is done: FAQ, refund rules and the escalation path are in the shared folder.");
  day(3, 15);
  await msg("Launch plan", A.leo, "Heads up: the payments provider moved our onboarding call to next week.");
  day(1, 10);
  const slip = await post(
    "Launch plan",
    A.leoAi,
    { kind: "evidence", subtype: "risk", body: "Payments onboarding now ends 30 January. That leaves two working days to test live payments before 3 February." },
    [{ kind: "contradicts", toId: date.id }],
  );
  void slip;
  await msg("Launch plan", A.leo, "I raised a rethink on the launch date. Please answer Keep or Reopen.");
  must(await commands.keepDecision(ctx, date.id, A.sam));

  // ---- Pricing: an open decision with evidence on both sides and stances from people and AIs.
  day(5, 9);
  await msg("Pricing", A.priya, "We need a launch price. I asked my ChatGPT to pull competitor pricing.");
  const plan = await post("Pricing", A.priya, {
    kind: "decision",
    title: "Which plan do we launch with?",
    options: [
      { id: "monthly", title: "Monthly, $12 per seat", summary: "Simple; easy to start; higher churn." },
      { id: "annual", title: "Annual, $120 per seat", summary: "Two months free; steadier revenue." },
      { id: "free", title: "Free tier plus Pro", summary: "Fast growth; support load from free users." },
    ],
  });
  await post("Pricing", A.priyaAi, { kind: "evidence", subtype: "claim", body: "Four of five close competitors charge $10 to $15 per seat per month; three offer an annual discount." }, [{ kind: "about", toId: plan.id }]);
  day(4, 14);
  await post("Pricing", A.sam, { kind: "evidence", subtype: "quote", body: "Pilot finance leads prefer one yearly invoice.", quote: "One invoice a year is much easier for us to approve." }, [{ kind: "supports", toId: plan.id }]);
  await post("Pricing", A.leo, { kind: "evidence", subtype: "risk", body: "A free tier would roughly double support tickets in the first month." }, [{ kind: "contradicts", toId: plan.id }]);
  await post("Pricing", A.samAi, { kind: "evidence", subtype: "question", body: "Do we need a monthly option for teams under five seats?" }, [{ kind: "about", toId: plan.id }]);
  day(2, 11);
  must(await commands.setAgreement(ctx, plan.id, A.sam, "agrees", "Annual matches what pilots asked for."));
  must(await commands.setAgreement(ctx, plan.id, A.priyaAi, "agrees"));
  must(await commands.setAgreement(ctx, plan.id, A.leo, "concern", "Keep a monthly plan for small teams."));
  await msg("Pricing", A.sam, "My vote is annual with a monthly fallback for small teams.");
  await msg("Pricing", A.priyaAi, "Drafted the pricing page copy for both annual and monthly so we can switch quickly.");
  await post("Pricing", A.priya, { kind: "task", title: "Update the pricing page" });

  // ---- Website refresh, Mobile app, Hiring, Support, Q1 roadmap: a little life in each room.
  day(3, 9);
  await msg("Website refresh", A.sam, "New hero copy is in review. Screenshots come from the beta build.");
  await post("Website refresh", A.maya, { kind: "task", title: "Pick the hero screenshot" });
  await msg("Mobile app", A.leoAi, "Build 1.4.2 is in TestFlight. Crash rate 0.3% over 120 sessions.");
  await post("Mobile app", A.leo, { kind: "decision", title: "Do we ship offline mode in 1.5?", options: [{ id: "yes", title: "Yes, in 1.5", summary: "Two more weeks." }, { id: "no", title: "No, in 1.6", summary: "Ship 1.5 on time." }] });
  await msg("Hiring", A.maya, "Second-round interviews for the support lead are on Thursday.");
  await post("Hiring", A.priya, { kind: "task", title: "Send the take-home brief to candidates" });
  await msg("Support", A.priyaAi, "This week: 42 tickets, median first reply 2 h 10 min. Top topic: invoices.");
  await msg("Q1 roadmap", A.maya, "Draft Q1 roadmap is up. Comments by Friday please.");

  // ---- Leads (people only): no AI here; one decision for the team leads.
  day(2, 16);
  await msg("Leads", A.maya, "Budget for the launch event: I propose we cap it at $8,000.");
  const budget = await post("Leads", A.maya, { kind: "decision", title: "Launch event budget", options: [{ id: "8k", title: "Cap at $8,000", summary: "Venue plus catering." }, { id: "12k", title: "Up to $12,000", summary: "Adds a video crew." }] });
  must(await commands.setAgreement(ctx, budget.id, A.sam, "agrees"));
  must(await commands.decide(ctx, budget.id, A.maya, "8k"));

  // ---- Today: fresh talk at the end of Launch plan.
  day(0, 9);
  await msg("Launch plan", A.samAi, "QA plan for the two-week window is ready for review.");
  await msg("Launch plan", A.priya, "Press note draft is attached to the task.");

  console.log(JSON.stringify({ team: teamSlug, rooms: [...rooms.values()].map((r) => [r.name, r.slug]) }));
}

void main();
