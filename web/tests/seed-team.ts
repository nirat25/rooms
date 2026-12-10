import { join } from "node:path";
import { commands, createAgent, type Author, type Room, type Vendor } from "@rooms/core";
import { createSqliteStore } from "@rooms/store/sqlite";

/**
 * Seeds one realistic team straight into the SQLite e2e store (the sign-up and team come from the UI):
 * 8 rooms with distinct names and photos, a people-only Leads room, 4 people each with an AI, decisions with
 * evidence, stances and a reopen request, tasks in every state, and 120 messages over three weeks.
 * Returns false when the suite runs on Postgres (there is no file to write to).
 */
export type Seeded = {
  teamId: string;
  rooms: Array<{ id: string; slug: string; name: string }>;
  leadsSlug: string;
  /** Slug of the room with the decisions, tasks and messages. */
  mainSlug: string;
  people: Array<{ id: string; name: string; email: string }>;
};

const DAY = 864e5;
const LINES = [
  "Pushed the new pricing table to staging, take a look when you can.",
  "Can someone check the invoice totals for EU customers? The VAT line looks off.",
  "The Q4 export is in the shared drive now.",
  "Talked to two customers about annual billing today. Both asked for a discount.",
  "Webhook retries look fine after the change.",
  "Let's keep the launch date unless churn moves.",
  "I'll take the onboarding emails, send me the copy deck.",
  "Checkout failed twice for a Dublin test card. Logs attached in the thread.",
  "Design review moved to Thursday, 10:30.",
  "Our biggest customer wants SSO before they renew.",
  "Updated the roadmap doc. The EU billing work now sits before the app.",
  "The invoice template renders badly in Outlook. Fixing it now.",
  "Anyone have the contact at the Frankfurt data centre?",
  "Support ticket volume is down 12% since the help centre update.",
  "I think we are underpricing the team plan. Numbers in the sheet.",
  "Quick sync tomorrow? Fifteen minutes is enough.",
  "Reran the churn query with trial users removed. It drops to 3.1%.",
  "Heads up: the staging database resets at midnight.",
  "Pricing page copy v2 is ready for review.",
  "Finance confirmed that annual invoices go out on the 1st.",
  "Two of the interview slots fell through. I'm rebooking them.",
  "The new onboarding checklist cut setup time in half in the test.",
  "I would not announce before the EU region is live.",
  "Merged the fix for duplicate invoice emails.",
  "Pen test report arrived. Nothing critical, three mediums.",
  "Can we pin the launch checklist somewhere everyone sees it?",
  "Dublin is cheaper but latency from Berlin is worse by about 20 ms.",
  "Customer from Lyon asked for euro invoices. Adding it to the list.",
  "I wrote up what we learned from the beta. It is short.",
  "Sorry, missed this. Looking now.",
  "The launch email draft is in the doc. Comments welcome.",
  "Latency graph looks flat after the cache change.",
  "We should decide on annual plans before the pricing page ships.",
  "Reminder: freeze starts Friday evening.",
  "Moved the demo to the afternoon so Ana can join.",
  "The sandbox keys expire on the 20th. Rotating them this week.",
  "I'll draft the FAQ from the support tickets.",
  "Is the Frankfurt quote still valid? It expires at the end of the month.",
  "Great call today. Notes are in the room.",
  "Rolled back the pricing experiment for new signups.",
];

const ROOMS: Array<{ name: string; plate: string; icon: string }> = [
  { name: "Pro launch", plate: "/rooms/plates/pro-launch.jpg", icon: "rocket" },
  { name: "Customer onboarding", plate: "/rooms/plates/onboarding.jpg", icon: "door" },
  { name: "EU billing", plate: "/rooms/plates/eu-billing.jpg", icon: "coin" },
  { name: "Hiring 2027", plate: "/rooms/plates/hiring-2.jpg", icon: "personplus" },
  { name: "Brand refresh", plate: "/rooms/plates/stone.jpg", icon: "palette" },
  { name: "Mobile app", plate: "/rooms/plates/walnut.jpg", icon: "chat" },
  { name: "Data warehouse", plate: "/rooms/plates/charcoal.jpg", icon: "database" },
  { name: "Offsite in Lisbon", plate: "/rooms/plates/black.jpg", icon: "compass" },
];

/** The e2e SQLite store, for tests that change data behind the UI. Null on Postgres runs. */
export async function e2eStore() {
  const dir = process.env.ROOMS_E2E_DIR;
  if (!dir || process.env.ROOMS_E2E_DATABASE_URL) return null;
  const store = createSqliteStore({ path: join(dir, "main.db") });
  await store.migrate();
  return store;
}

export async function seedTeam(teamSlug: string, ownerEmail: string): Promise<Seeded | false> {
  const store = await e2eStore();
  if (!store) return false;
  const team = (await store.getTeamBySlug(teamSlug))!;
  const owner = (await store.getPersonByEmail(ownerEmail))!;
  const uid = () => Math.random().toString(36).slice(2, 8);

  const others: Array<{ name: string; vendor: Vendor; machine: string; label: string }> = [
    { name: "Theo Okonkwo", vendor: "cursor", machine: "theo-mbp", label: "Theo's Cursor" },
    { name: "Ana Lopez", vendor: "claude-code", machine: "ana-studio", label: "Ana's Claude Code" },
    { name: "Eli Park", vendor: "codex", machine: "eli-linux", label: "Eli's Codex" },
  ];
  const people = [{ id: owner.id, name: owner.name, email: ownerEmail }];
  const ais: Author[] = [];
  const { agent: ownerAgent } = await createAgent({ personId: owner.id, teamId: team.id, vendor: "claude", machine: "owner-mbp", label: "Claude" });
  await store.putAgent(ownerAgent);
  ais.push({ personId: owner.id, agentId: ownerAgent.id });
  for (const o of others) {
    const p = { id: `p_${uid()}${uid()}`, email: `${o.name.split(" ")[0]!.toLowerCase()}-${uid()}@example.com`, name: o.name };
    await store.putPerson(p);
    await store.putMembership({ teamId: team.id, personId: p.id, role: "member" });
    const { agent } = await createAgent({ personId: p.id, teamId: team.id, vendor: o.vendor, machine: o.machine, label: o.label });
    await store.putAgent(agent);
    people.push(p);
    ais.push({ personId: p.id, agentId: agent.id });
  }

  const rooms: Room[] = [];
  const mk = async (name: string, plate: string | undefined, icon: string | undefined, peopleOnly = false) => {
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${uid()}`;
    const room: Room = { id: `rom_${uid()}${uid()}`, teamId: team.id, name, slug, ...(peopleOnly ? { peopleOnly: true } : {}), ...(icon ? { icon } : {}), ...(plate ? { plate } : {}) };
    await store.putRoom(room);
    for (const p of people) await store.addRoomMember({ roomId: room.id, personId: p.id });
    rooms.push(room);
    return room;
  };
  for (const r of ROOMS) await mk(r.name, r.plate, r.icon);
  const leads = await mk("Leads", "/rooms/plates/espresso.jpg", "lock", true);
  const main = rooms[0]!;

  let at = Date.now() - 21 * DAY;
  const ctx = { store, now: () => new Date((at += 1000)).toISOString() };
  const day = (d: number, minute: number) => {
    const now = new Date();
    at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, 12, minute).getTime();
  };
  const human = (i: number): Author => ({ personId: people[i]!.id, agentId: null });
  const ok = <T>(r: { ok: boolean; errors?: string[]; value?: T }, what: string): T => {
    if (!r.ok) throw new Error(`seed ${what}: ${(r.errors ?? []).join("; ")}`);
    return r.value as T;
  };

  day(19, 0);
  const post = async (room: Room, a: Author, draft: Record<string, unknown>) => ok(await commands.postItem(ctx, room.id, a, draft), String(draft.kind)).item;

  // Decisions: one decided with evidence and a revisit, one open with stances, one decided and challenged.
  const price = await post(main, ais[0]!, {
    kind: "decision",
    title: "How should Pro be priced?",
    options: [
      { id: "usage", title: "Usage-based", summary: "$12 a month plus $0.40 per active seat." },
      { id: "flat", title: "Flat $29", summary: "Simple to explain." },
    ],
  });
  day(13, 20);
  const annual = await post(main, ais[1]!, { kind: "decision", title: "Offer an annual plan?", options: [{ id: "yes", title: "Yes", summary: "Two months free." }, { id: "no", title: "No", summary: "Keep monthly only." }] });
  day(9, 40);
  const region = await post(main, human(2), { kind: "decision", title: "Which cloud region for EU data?", options: [{ id: "fra", title: "Frankfurt", summary: "Closest to most customers." }, { id: "dub", title: "Dublin", summary: "Cheaper, slightly farther." }] });
  day(8, 15);
  const ev1 = await post(main, ais[2]!, { kind: "evidence", subtype: "quote", body: "Teams want to pay for who uses it.", quote: "We only want to pay for active seats.", source: { label: "Customer call 3 Dec" } });
  const ev2 = await post(main, ais[1]!, { kind: "evidence", subtype: "claim", body: "Usage pricing is easy to compare with rivals." });
  const ev3 = await post(main, human(3), { kind: "evidence", subtype: "risk", body: "Heavy teams could cost more than we plan for." });
  for (const [ev, dec, kind] of [[ev1, price, "supports"], [ev2, price, "supports"], [ev3, price, "contradicts"], [ev2, annual, "supports"]] as const) {
    ok(await commands.linkItems(ctx, main.id, human(1), ev.id, dec.id, kind), "link");
  }
  day(6, 30);
  ok(await commands.decide(ctx, price.id, ais[0]!, "usage"), "decide");
  ok(await commands.cutOption(ctx, price.id, ais[0]!, "flat", "Hides the cost of heavy teams."), "cut");
  ok(await commands.postItem(ctx, main.id, ais[0]!, { kind: "check", decisionId: price.id, condition: "churn passes 4%", ownerPersonId: owner.id, dueOn: "2027-02-26" }), "check");
  ok(await commands.setAgreement(ctx, annual.id, human(0), "agrees"), "stance");
  ok(await commands.setAgreement(ctx, annual.id, human(1), "concern", "Support load doubles for finance questions."), "stance");
  ok(await commands.setAgreement(ctx, annual.id, ais[2]!, "agrees"), "stance");
  day(5, 10);
  ok(await commands.decide(ctx, region.id, human(2), "fra"), "decide");
  day(2, 45);
  // Theo's Cursor raises the challenge, so the reopen band reads "Theo Okonkwo via Cursor asks to reopen: ...".
  const challenge = await post(main, ais[1]!, { kind: "evidence", subtype: "claim", body: "Frankfurt capacity is sold out until March.", quote: "Frankfurt takes no new tenants before March." });
  ok(await commands.linkItems(ctx, main.id, ais[1]!, challenge.id, region.id, "contradicts"), "challenge");

  // A decision in another room, so the Leads log has rows from several rooms.
  day(11, 5);
  const hire = await post(rooms[3]!, human(1), { kind: "decision", title: "Hire a second designer?", options: [{ id: "yes", title: "Yes, in Q1", summary: "Opens the role in January." }, { id: "wait", title: "Wait", summary: "Revisit after the launch." }] });
  day(4, 25);
  ok(await commands.decide(ctx, hire.id, human(1), "wait"), "decide");
  day(1, 50);
  const lead = await post(leads, human(0), { kind: "decision", title: "Share the Q1 budget with the whole team?", options: [{ id: "yes", title: "Yes", summary: "Full numbers." }, { id: "no", title: "No", summary: "Headlines only." }] });
  void lead;

  // Tasks in every state: open, claimed by a person, claimed by an AI, done.
  const t = async (title: string, body?: string) => post(main, human(0), { kind: "task", title, ...(body ? { body } : {}) });
  day(17, 10);
  await t("Draft the pricing page copy");
  day(6, 35);
  await t("Export Q4 churn by plan", "Needed for the 4% check.");
  day(16, 20);
  const claimed = await t("Set up the EU billing webhook");
  day(15, 0);
  ok(await commands.claimTask(ctx, claimed.id, ais[1]!), "claim");
  day(8, 40);
  const mine = await t("Write the launch email");
  day(2, 15);
  ok(await commands.claimTask(ctx, mine.id, human(0)), "claim");
  day(14, 30);
  const done = await t("Book the customer interviews");
  ok(await commands.claimTask(ctx, done.id, human(2)), "claim");
  day(10, 15);
  ok(await commands.completeTask(ctx, done.id, human(2)), "done");
  day(12, 5);
  const done2 = await t("Pick the invoice template");
  ok(await commands.claimTask(ctx, done2.id, ais[3]!), "claim");
  day(7, 50);
  ok(await commands.completeTask(ctx, done2.id, ais[3]!), "done");
  // More finished work, so the Done lane has more than it shows.
  const finished: Array<[string, number, number]> = [
    ["Rotate the sandbox keys", 12, 1],
    ["Move the demo to the afternoon", 11, 2],
    ["Write the FAQ from support tickets", 9, 0],
    ["Pin the launch checklist", 5, 3],
    ["Rebook two interview slots", 4, 2],
  ];
  for (const [title, d, who] of finished) {
    day(d + 3, 5);
    const x = await t(title);
    ok(await commands.claimTask(ctx, x.id, human(who)), "claim");
    day(d, 30);
    ok(await commands.completeTask(ctx, x.id, human(who)), "done");
  }

  // 120 messages across three weeks, from people and AIs, some replying to the decision.
  for (let i = 1; i <= 120; i++) {
    day(20 - Math.floor((i - 1) / 6), ((i - 1) % 6) * 7);
    const who = i % 3 === 0 ? ais[i % 4]! : human(i % 4);
    const parts = [LINES[(i * 7 + (i >> 3)) % LINES.length]!];
    // A mention goes to someone else, never to the author.
    if (i % 15 === 0) parts.push(`cc @${people[(i % 4 + 1) % 4]!.name.split(" ")[0]}`);
    const draft: { kind: "message"; body: string; parentId?: string } = { kind: "message", body: parts.join(" ") };
    if (i % 8 === 0) draft.parentId = price.id;
    ok(await commands.postItem(ctx, main.id, who, draft), `message ${i}`);
  }
  // Notes in Leads.
  day(2, 0);
  await post(leads, human(0), { kind: "message", body: "Reminder: board update on the 14th. Keep the numbers to one page." });
  await post(leads, human(1), { kind: "message", body: "I will bring the hiring plan." });

  return { teamId: team.id, rooms: rooms.map((r) => ({ id: r.id, slug: r.slug, name: r.name })), leadsSlug: leads.slug, mainSlug: main.slug, people };
}
