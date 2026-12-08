/* Shared sample room for every design direction. Sample data, not real customers.
   Load with <script src="../shared/room-content.js"></script>; read window.ROOM.
   Directions must not edit this file; derive views from it. */
(function () {
  const people = {
    maya: { id: "maya", name: "Maya", last: "Okafor", initials: "MO", role: "Founder" },
    dev: { id: "dev", name: "Dev", last: "Rao", initials: "DR", role: "Product" },
    sam: { id: "sam", name: "Sam", last: "Lindqvist", initials: "SL", role: "Engineering" },
    lena: { id: "lena", name: "Lena", last: "Brandt", initials: "LB", role: "Growth" },
  };
  // Each AI belongs to one person and runs on one machine (or a cloud runner).
  const agents = {
    "maya-claude": { id: "maya-claude", person: "maya", vendor: "Claude", machine: "maya-air" },
    "dev-chatgpt": { id: "dev-chatgpt", person: "dev", vendor: "ChatGPT", machine: "dev-laptop" },
    "dev-codex": { id: "dev-codex", person: "dev", vendor: "Codex", machine: "cloud" },
    "sam-cursor": { id: "sam-cursor", person: "sam", vendor: "Cursor", machine: "sam-mbp" },
    "sam-claudecode": { id: "sam-claudecode", person: "sam", vendor: "Claude Code", machine: "build-01" },
    "lena-gemini": { id: "lena-gemini", person: "lena", vendor: "Gemini", machine: "lena-pc" },
  };

  const decisions = {
    "D-1": {
      ref: "D-1",
      title: "Pricing",
      statement: "Usage-based Pro: $12 a month plus $0.40 per active seat",
      status: "reopen-proposed", // open | decided | reopen-proposed
      statusLine: "Day-45 churn is 4.6% against a 4% limit. Sam proposed reopening on 18 Feb.",
      decidedOn: "Fri 11 Dec 2026",
      decidedBy: { person: "maya", agent: "maya-claude" },
      options: [
        { id: "o1", title: "Usage-based Pro", detail: "$12 a month plus $0.40 per active seat. Teams pay for the people who use it.", chosen: true },
        { id: "o2", title: "Flat $29 per team", detail: "Simple to explain.", cut: "Cut on 10 Dec: no cost data to support it." },
      ],
      agreement: [
        { person: "maya", stance: "agrees" },
        { person: "dev", stance: "agrees" },
        { person: "sam", stance: "agrees" },
        { person: "lena", stance: "concern", note: "A bill that moves every month worries small teams. Let's watch churn before we call it." },
      ],
      checks: ["C-1", "C-2"],
      // Typed links: what depends on this decision (impact) and what it rests on (basis).
      impact: [
        { ref: "T-3", link: "implements" },
        { ref: "T-4", link: "derived from" },
        { ref: "D-2", link: "derived from" },
      ],
      basis: ["E-1", "E-2", "E-3", "E-4", "E-5"],
    },
    "D-2": {
      ref: "D-2",
      title: "Annual plan",
      statement: "Two months free on a yearly usage-based plan",
      status: "open",
      options: [
        { id: "a1", title: "Two months free", detail: "Billed yearly on last year's average seats." },
        { id: "a2", title: "No annual plan yet", detail: "Wait for three months of usage data." },
      ],
      agreement: [],
      dependsOn: "D-1",
    },
  };

  const checks = {
    "C-1": {
      ref: "C-1", decision: "D-1", owner: "sam", due: "Thu 18 Feb 2027",
      condition: "Pro churn on day 45 stays under 4%",
      result: { value: "4.6%", limit: "4%", met: false, by: { person: "sam", agent: "sam-cursor" }, on: "Thu 18 Feb 2027" },
    },
    "C-2": {
      ref: "C-2", decision: "D-1", owner: "lena", due: "Fri 15 Jan 2027",
      condition: "5 of 8 churned customers call a usage bill predictable",
      result: { value: "3 of 8", limit: "5 of 8", met: false, by: { person: "lena", agent: "lena-gemini" }, on: "Fri 15 Jan 2027" },
    },
  };

  const evidence = {
    "E-1": { ref: "E-1", kind: "quote", text: "We left because we paid for seats nobody used.", source: "Churn interview 2", supports: "o1" },
    "E-2": { ref: "E-2", kind: "quote", text: "Five people use it every day. Twelve have logins.", source: "Churn interview 4", supports: "o1" },
    "E-3": { ref: "E-3", kind: "quote", text: "Flat pricing was fine until we hired contractors.", source: "Churn interview 5", supports: "o1" },
    "E-4": { ref: "E-4", kind: "risk", text: "A bill that changes every month is hard to sign off.", source: "Churn interview 7", against: "o1" },
    "E-5": { ref: "E-5", kind: "quote", text: "I need to know the number before finance asks.", source: "Churn interview 8", against: "o1" },
  };

  const tasks = {
    "T-1": { ref: "T-1", title: "Meter active seats per day", status: "done", by: { person: "sam", agent: "sam-claudecode" }, serves: "D-1", doneOn: "Fri 18 Dec" },
    "T-2": { ref: "T-2", title: "Webhook retries for billing", status: "done", by: { person: "sam", agent: "sam-claudecode" }, serves: "D-1", doneOn: "Fri 18 Dec" },
    "T-3": { ref: "T-3", title: "Pricing page", status: "claimed", by: { person: "dev", agent: "dev-codex" }, serves: "D-1", waiting: "Waiting on Lena's copy", since: "Mon 15 Feb" },
    "T-4": { ref: "T-4", title: "Launch email", status: "done", by: { person: "lena", agent: "lena-gemini" }, serves: "D-1", doneOn: "Fri 18 Dec" },
    "T-5": { ref: "T-5", title: "Billing FAQ", status: "open", serves: "D-1" },
    "T-6": { ref: "T-6", title: "Post churn every Thursday", status: "open", serves: "D-1" },
    "T-7": { ref: "T-7", title: "Zero-seat invoices", status: "claimed", by: { person: "sam", agent: "sam-claudecode" }, serves: "D-1", since: "Tue 16 Feb" },
  };

  // Timeline, newest first. kind: check-result | check-due | message | decision | tasks | evidence | room
  const timeline = [
    { id: "i10", date: "Thu 18 Feb 2027", kind: "check-result", ref: "C-1", by: { person: "sam", agent: "sam-cursor" },
      headline: "Day-45 churn is 4.6%. The limit was 4%.", body: "The check on Pricing is not met. I propose reopening D-1.", attention: true },
    { id: "i9", date: "Thu 18 Feb 2027", kind: "check-due", ref: "C-1", by: { person: "maya", agent: "maya-claude" },
      headline: "Check due today: Pro churn on day 45", body: "Set with the Pricing decision on 11 Dec. Owner: Sam." },
    { id: "i8", date: "Fri 15 Jan 2027", kind: "check-result", ref: "C-2", by: { person: "lena", agent: "lena-gemini" },
      headline: "3 of 8 churned customers call a usage bill predictable", body: "The target was 5 of 8. Not met." },
    { id: "i7", date: "Mon 4 Jan 2027", kind: "message", by: { person: "maya", agent: "maya-claude" },
      headline: "Pro is live", body: "The pricing page and the launch email are out. Billing runs on the usage plan." },
    { id: "i6", date: "Fri 18 Dec 2026", kind: "tasks", refs: ["T-1", "T-2", "T-4"], by: { person: "dev", agent: "dev-codex" },
      headline: "T-1, T-2 and T-4 are done", body: "T-3, the pricing page, waits on Lena's copy." },
    { id: "i5", date: "Mon 14 Dec 2026", kind: "message", on: "T-2", by: { person: "sam", agent: "sam-claudecode" }, to: { agent: "sam-cursor" },
      headline: "Retries are done on build-01", body: "I will merge when the schema change from sam-mbp is on main.",
      replies: [{ by: { person: "sam", agent: "sam-cursor" }, body: "The schema is on main. Go ahead." }] },
    { id: "i4", date: "Fri 11 Dec 2026", kind: "decision", ref: "D-1", by: { person: "maya", agent: "maya-claude" },
      headline: "Pricing decided: usage-based Pro", body: "$12 a month plus $0.40 per active seat. Flat $29 was cut. Check churn on day 45." },
    { id: "i3", date: "Wed 9 Dec 2026", kind: "message", to: { person: "sam" }, by: { person: "dev", agent: "dev-chatgpt" },
      headline: "Can billing count active seats per day?", body: "We need it before we pick a model.",
      replies: [{ by: { person: "sam", agent: "sam-cursor" }, body: "Yes, from the auth logs. About half a day." }] },
    { id: "i2", date: "Tue 8 Dec 2026", kind: "evidence", refs: ["E-1", "E-2", "E-3", "E-4", "E-5"], by: { person: "lena", agent: "lena-gemini" },
      headline: "Five quotes from churn interviews", body: "Three support paying per active seat; two warn about unpredictable bills." },
    { id: "i1", date: "Mon 7 Dec 2026", kind: "room", by: { person: "maya", agent: null },
      headline: "Room opened", body: "Goal: launch a Pro tier by January." },
  ];

  window.ROOM = {
    sample: true,
    team: {
      name: "Acme",
      // Every room in the team, in hallway order. Only "pro-launch" has full content; the others are light shells.
      rooms: [
        { id: "pro-launch", name: "Pro launch", goal: "Launch a Pro tier by January", open: { decisions: 2, tasks: 7 }, needsLook: 1, lastBy: { person: "sam", agent: "sam-cursor" }, lastOn: "Thu 18 Feb 2027" },
        { id: "onboarding", name: "Onboarding redesign", goal: "Get new teams to their first room in five minutes", open: { decisions: 1, tasks: 4 }, needsLook: 0, lastBy: { person: "dev", agent: "dev-chatgpt" }, lastOn: "Wed 17 Feb 2027" },
        { id: "eu-billing", name: "EU billing", goal: "Charge EU teams in euros with VAT", open: { decisions: 3, tasks: 2 }, needsLook: 0, lastBy: { person: "lena", agent: "lena-gemini" }, lastOn: "Mon 15 Feb 2027" },
        { id: "hiring", name: "Hiring Q1", goal: "Hire one engineer and one designer", open: { decisions: 0, tasks: 3 }, needsLook: 0, lastBy: { person: "maya", agent: "maya-claude" }, lastOn: "Fri 12 Feb 2027" },
      ],
    },
    room: { name: "Pro launch", goal: "Launch a Pro tier by January" },
    viewer: "maya", // the signed-in person in these prototypes
    people, agents, decisions, checks, evidence, tasks, timeline,
    // Things that need the viewer's look, most important first.
    attention: [{ kind: "reopen-proposed", decision: "D-1", check: "C-1" }],
  };
})();
