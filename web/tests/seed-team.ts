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
    { name: "Dev Okonkwo", vendor: "cursor", machine: "dev-mbp", label: "Dev's Cursor" },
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

  day(18, 0);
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
  const annual = await post(main, ais[1]!, { kind: "decision", title: "Offer an annual plan?", options: [{ id: "yes", title: "Yes", summary: "Two months free." }, { id: "no", title: "No", summary: "Keep monthly only." }] });
  const region = await post(main, human(2), { kind: "decision", title: "Which cloud region for EU data?", options: [{ id: "fra", title: "Frankfurt", summary: "Closest to most customers." }, { id: "dub", title: "Dublin", summary: "Cheaper, slightly farther." }] });
  const ev1 = await post(main, ais[2]!, { kind: "evidence", subtype: "quote", body: "Teams want to pay for who uses it.", quote: "We only want to pay for active seats.", source: { label: "Customer call 3 Dec" } });
  const ev2 = await post(main, ais[1]!, { kind: "evidence", subtype: "claim", body: "Usage pricing is easy to compare with rivals." });
  const ev3 = await post(main, human(3), { kind: "evidence", subtype: "risk", body: "Heavy teams could cost more than we plan for." });
  for (const [ev, dec, kind] of [[ev1, price, "supports"], [ev2, price, "supports"], [ev3, price, "contradicts"], [ev2, annual, "supports"]] as const) {
    ok(await commands.linkItems(ctx, main.id, human(1), ev.id, dec.id, kind), "link");
  }
  ok(await commands.decide(ctx, price.id, ais[0]!, "usage"), "decide");
  ok(await commands.cutOption(ctx, price.id, ais[0]!, "flat", "Hides the cost of heavy teams."), "cut");
  ok(await commands.postItem(ctx, main.id, ais[0]!, { kind: "check", decisionId: price.id, condition: "churn passes 4%", ownerPersonId: owner.id, dueOn: "2027-02-26" }), "check");
  ok(await commands.setAgreement(ctx, annual.id, human(0), "agrees"), "stance");
  ok(await commands.setAgreement(ctx, annual.id, human(1), "concern", "Support load doubles for finance questions."), "stance");
  ok(await commands.setAgreement(ctx, annual.id, ais[2]!, "agrees"), "stance");
  ok(await commands.decide(ctx, region.id, human(2), "fra"), "decide");
  const challenge = await post(main, human(3), { kind: "evidence", subtype: "claim", body: "Frankfurt capacity is sold out until March.", quote: "No new tenants before March." });
  ok(await commands.linkItems(ctx, main.id, human(3), challenge.id, region.id, "contradicts"), "challenge");

  // A decision in another room, so the Leads log has rows from several rooms.
  const hire = await post(rooms[3]!, human(1), { kind: "decision", title: "Hire a second designer?", options: [{ id: "yes", title: "Yes, in Q1", summary: "Opens the role in January." }, { id: "wait", title: "Wait", summary: "Revisit after the launch." }] });
  ok(await commands.decide(ctx, hire.id, human(1), "wait"), "decide");
  const lead = await post(leads, human(0), { kind: "decision", title: "Share the Q1 budget with the whole team?", options: [{ id: "yes", title: "Yes", summary: "Full numbers." }, { id: "no", title: "No", summary: "Headlines only." }] });
  void lead;

  // Tasks in every state: open, claimed by a person, claimed by an AI, done.
  const t = async (title: string, body?: string) => post(main, human(0), { kind: "task", title, ...(body ? { body } : {}) });
  await t("Draft the pricing page copy");
  await t("Export Q4 churn by plan", "Needed for the 4% check.");
  const claimed = await t("Set up the EU billing webhook");
  ok(await commands.claimTask(ctx, claimed.id, ais[1]!), "claim");
  const mine = await t("Write the launch email");
  ok(await commands.claimTask(ctx, mine.id, human(0)), "claim");
  const done = await t("Book the customer interviews");
  ok(await commands.claimTask(ctx, done.id, human(2)), "claim");
  ok(await commands.completeTask(ctx, done.id, human(2)), "done");
  const done2 = await t("Pick the invoice template");
  ok(await commands.claimTask(ctx, done2.id, ais[3]!), "claim");
  ok(await commands.completeTask(ctx, done2.id, ais[3]!), "done");

  // 120 messages across three weeks, from people and AIs, some replying to the decision.
  for (let i = 1; i <= 120; i++) {
    day(20 - Math.floor((i - 1) / 6), ((i - 1) % 6) * 7);
    const who = i % 3 === 0 ? ais[i % 4]! : human(i % 4);
    const parts = [
      [
        "Pushed the new pricing table to staging.",
        "Can someone check the invoice totals for EU customers?",
        "The Q4 export is in the shared drive now.",
        "I talked to two customers about annual billing today.",
        "Webhook retries look fine after the change.",
        "Let's keep the launch date unless churn moves.",
      ][i % 6]!,
      `(note ${i})`,
    ];
    if (i % 10 === 0) parts.push("about the invoice");
    if (i % 15 === 0) parts.push(`cc @${people[0]!.name.split(" ")[0]}`);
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
