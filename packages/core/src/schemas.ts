/**
 * Domain schemas (zod) and typed validation. Types are inferred from the
 * schemas so there is one definition. The MCP server reuses these schemas.
 *
 * Validation never throws. It returns `Result` with readable messages such as
 * `options[1].title: must not be blank`.
 */
import { z } from "zod";
import { invalid, ok, type Result } from "./result";

// ---------- primitives ----------

const MAX_TITLE = 200;
const MAX_TEXT = 20_000;

const id = z.string().min(1, "must not be empty").max(128, "is too long (max 128)");

const nonBlank = (max: number) =>
  z
    .string()
    .max(max, `is too long (max ${max} characters)`)
    .refine((s) => s.trim().length > 0, "must not be blank");

const isoTime = z
  .string()
  .refine(
    (s) => /^\d{4}-\d{2}-\d{2}T/.test(s) && !Number.isNaN(Date.parse(s)),
    "must be an ISO 8601 timestamp such as 2026-12-08T10:00:00.000Z",
  );

function isRealDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date in YYYY-MM-DD format")
  .refine(isRealDate, "must be a real calendar date");

const httpUrl = z.string().refine((s) => {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}, "must be an http or https URL");

const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be lowercase letters, digits and single dashes (for example 'launch-plan')")
  .max(64, "is too long (max 64)");

// ---------- enums ----------

export const VENDORS = ["claude", "chatgpt", "cursor", "claude-code", "codex", "gemini", "other"] as const;
export const ITEM_KINDS = ["message", "task", "evidence", "decision", "check"] as const;
export const LINK_KINDS = [
  "supports",
  "contradicts",
  "implements",
  "derived_from",
  "about",
  "blocks",
  "checks",
  "supersedes",
] as const;
export const EVIDENCE_SUBTYPES = ["quote", "claim", "assumption", "risk", "question"] as const;
export const TASK_STATUSES = ["open", "claimed", "done"] as const;
export const DECISION_STATUSES = ["open", "decided", "reopened"] as const;
export const STANCES = ["agrees", "concern", "disagrees"] as const;

export type Vendor = (typeof VENDORS)[number];
export type ItemKind = (typeof ITEM_KINDS)[number];
export type LinkKind = (typeof LINK_KINDS)[number];

// ---------- people, teams, rooms, agents ----------

export const TeamSchema = z.strictObject({ id, name: nonBlank(MAX_TITLE), slug });
export const PersonSchema = z.strictObject({
  id,
  email: z.string().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "must be an email address"),
  name: nonBlank(MAX_TITLE),
});
export const MembershipSchema = z.strictObject({
  teamId: id,
  personId: id,
  role: z.enum(["owner", "member"]),
});
export const RoomSchema = z.strictObject({
  id,
  teamId: id,
  name: nonBlank(MAX_TITLE),
  slug,
  archivedAt: isoTime.optional(),
  /** People-only room: no agent token or read link can reach it, and server-side AI is off. Absent means false. */
  peopleOnly: z.boolean().optional(),
  /** Icon key chosen for the room. Absent means the UI auto-picks one from the name. */
  icon: z.string().min(1).max(32).optional(),
  /** Plate (photo) address chosen for the room. Absent means the UI auto-picks one. */
  plate: z.string().min(1).max(200).optional(),
});
export const RoomMemberSchema = z.strictObject({ roomId: id, personId: id });
export const AgentSchema = z.strictObject({
  id,
  personId: id,
  teamId: id,
  vendor: z.enum(VENDORS),
  machine: nonBlank(100),
  label: nonBlank(100),
  tokenHash: z.string().regex(/^[0-9a-f]{64}$/, "must be a SHA-256 hex digest"),
  revokedAt: isoTime.optional(),
  /** How the agent signs in. Absent means a static token. "oauth" agents are made by "Sign in with Rooms". */
  source: z.enum(["token", "oauth"]).optional(),
  /** The app's name as it registered itself (OAuth agents). */
  clientName: nonBlank(100).optional(),
  /** The OAuth client id this agent belongs to. One agent per (person, team, client). */
  oauthClientId: z.string().min(1).max(2048).optional(),
  createdAt: isoTime.optional(),
  /** Last authenticated MCP call, at most once a minute. A setup check only; never show it as presence. */
  lastUsedAt: isoTime.optional(),
});
/** A read-only link to one room. Only the token hash is stored. */
export const ReadLinkSchema = z.strictObject({
  id,
  roomId: id,
  tokenHash: z.string().regex(/^[0-9a-f]{64}$/, "must be a SHA-256 hex digest"),
  createdByPersonId: id,
  createdAt: isoTime,
  revokedAt: isoTime.optional(),
});

export type Team = z.infer<typeof TeamSchema>;
export type Person = z.infer<typeof PersonSchema>;
export type Membership = z.infer<typeof MembershipSchema>;
export type Room = z.infer<typeof RoomSchema>;
export type RoomMember = z.infer<typeof RoomMemberSchema>;
export type Agent = z.infer<typeof AgentSchema>;
export type ReadLink = z.infer<typeof ReadLinkSchema>;

/** Pending team + room invite for an email address awaiting sign-up. */
export interface TeamInvite {
  id: string;
  teamId: string;
  /** Lowercased email address. */
  email: string;
  /** Room ids in `teamId` to add the person to when they sign up. */
  roomIds: string[];
  invitedByPersonId: string;
  createdAt: string;
  /** SHA-256 hex of the secret in the invite link. The secret itself is never stored. */
  tokenHash: string;
}

/** One admin or security action in a team. Never a record of reading or viewing. */
export interface AuditEvent {
  id: string;
  teamId: string;
  at: string;
  actorId: string;
  actorName: string;
  action: string;
  /** Small, readable facts about the action. Never a secret. */
  detail: Record<string, string>;
}

/** Whether `email` is in a comma-separated list, ignoring case. An unset or empty list matches nobody. */
export function inEmailList(list: string | undefined, email: string): boolean {
  const want = email.trim().toLowerCase();
  return !!want && (list ?? "").split(",").some((e) => e.trim().toLowerCase() === want);
}

// ---------- items ----------

export const AuthorSchema = z.strictObject({ personId: id, agentId: id.nullable() });
export const SourceSchema = z.strictObject({
  label: nonBlank(200),
  url: httpUrl.optional(),
  quote: nonBlank(2000).optional(),
});

export type Author = z.infer<typeof AuthorSchema>;
export type Source = z.infer<typeof SourceSchema>;

const baseShape = {
  id,
  roomId: id,
  author: AuthorSchema,
  createdAt: isoTime,
  updatedAt: isoTime,
  version: z.number().int().min(1, "must be an integer of at least 1"),
  source: SourceSchema.optional(),
};

const RecipientSchema = z
  .strictObject({ personId: id.optional(), agentId: id.optional() })
  .refine(
    (t) => (t.personId === undefined) !== (t.agentId === undefined),
    "must set exactly one of personId or agentId",
  );

const OptionSchema = z.strictObject({
  id,
  title: nonBlank(MAX_TITLE),
  summary: nonBlank(2000),
  cut: z.strictObject({ reason: nonBlank(1000) }).optional(),
});
const AgreementSchema = z.strictObject({
  personId: id,
  stance: z.enum(STANCES),
  note: nonBlank(1000).optional(),
  /** Set when an AI recorded the stance for the person. The stance is the person's; this keeps the signature. */
  agentId: id.optional(),
});
/** A member's answer "keep the decision" to a reopen request. */
const KeptSchema = z.strictObject({ personId: id, agentId: id.optional(), at: isoTime });
const ClaimSchema = z.strictObject({ by: AuthorSchema, at: isoTime });
const CheckResultSchema = z.strictObject({
  value: nonBlank(2000),
  met: z.boolean(),
  postedBy: AuthorSchema,
  at: isoTime,
});

const MessageSchema = z.strictObject({
  ...baseShape,
  kind: z.literal("message"),
  body: nonBlank(MAX_TEXT),
  to: RecipientSchema.optional(),
  parentId: id.optional(),
});
const TaskSchema = z.strictObject({
  ...baseShape,
  kind: z.literal("task"),
  number: z.number().int().min(1),
  title: nonBlank(MAX_TITLE),
  body: nonBlank(MAX_TEXT).optional(),
  status: z.enum(TASK_STATUSES),
  claim: ClaimSchema.optional(),
  doneAt: isoTime.optional(),
});
const EvidenceSchema = z.strictObject({
  ...baseShape,
  kind: z.literal("evidence"),
  subtype: z.enum(EVIDENCE_SUBTYPES),
  body: nonBlank(MAX_TEXT),
  quote: nonBlank(2000).optional(),
});
const DecisionSchema = z.strictObject({
  ...baseShape,
  kind: z.literal("decision"),
  number: z.number().int().min(1),
  title: nonBlank(MAX_TITLE),
  status: z.enum(DECISION_STATUSES),
  options: z.array(OptionSchema),
  chosenOptionId: id.optional(),
  agreement: z.array(AgreementSchema),
  /** Members who answered a reopen request with "keep". Cleared when the decision is reopened or decided. */
  reopenKept: z.array(KeptSchema).optional(),
  decidedAt: isoTime.optional(),
  reopenedAt: isoTime.optional(),
});
const CheckSchema = z.strictObject({
  ...baseShape,
  kind: z.literal("check"),
  decisionId: id,
  condition: nonBlank(2000),
  ownerPersonId: id,
  dueOn: dateOnly,
  result: CheckResultSchema.optional(),
});

export type MessageItem = z.infer<typeof MessageSchema>;
export type TaskItem = z.infer<typeof TaskSchema>;
export type EvidenceItem = z.infer<typeof EvidenceSchema>;
export type DecisionItem = z.infer<typeof DecisionSchema>;
export type CheckItem = z.infer<typeof CheckSchema>;
export type Item = MessageItem | TaskItem | EvidenceItem | DecisionItem | CheckItem;
export type DecisionOption = DecisionItem["options"][number];
export type Agreement = DecisionItem["agreement"][number];
export type ReopenKept = NonNullable<DecisionItem["reopenKept"]>[number];

type Issue = (message: string, path?: (string | number)[]) => void;

function checkItemRules(item: Item, add: Issue): void {
  switch (item.kind) {
    case "task": {
      if (item.status === "open" && (item.claim || item.doneAt)) {
        add("an open task must not have a claim or doneAt", ["status"]);
      }
      if (item.status === "claimed") {
        if (!item.claim) add("a claimed task needs a claim {by, at}", ["claim"]);
        if (item.doneAt) add("a claimed task must not have doneAt", ["doneAt"]);
      }
      if (item.status === "done") {
        if (!item.doneAt) add("a done task needs doneAt", ["doneAt"]);
      }
      return;
    }
    case "decision": {
      const ids = new Set<string>();
      item.options.forEach((o, i) => {
        if (ids.has(o.id)) add(`duplicate option id "${o.id}"`, ["options", i, "id"]);
        ids.add(o.id);
      });
      const seen = new Set<string>();
      item.agreement.forEach((a, i) => {
        if (seen.has(a.personId)) add("each person may have only one agreement entry", ["agreement", i, "personId"]);
        seen.add(a.personId);
      });
      const kept = new Set<string>();
      (item.reopenKept ?? []).forEach((k, i) => {
        if (kept.has(k.personId)) add("each person may keep a decision only once", ["reopenKept", i, "personId"]);
        kept.add(k.personId);
      });
      if (item.status === "decided") {
        if (!item.chosenOptionId) add("a decided decision needs chosenOptionId", ["chosenOptionId"]);
        else {
          const chosen = item.options.find((o) => o.id === item.chosenOptionId);
          if (!chosen) add(`chosenOptionId "${item.chosenOptionId}" is not one of the options`, ["chosenOptionId"]);
          else if (chosen.cut) add("the chosen option has been cut and cannot be chosen", ["chosenOptionId"]);
        }
        if (!item.decidedAt) add("a decided decision needs decidedAt", ["decidedAt"]);
      } else {
        if (item.chosenOptionId) add(`a ${item.status} decision must not have chosenOptionId`, ["chosenOptionId"]);
      }
      if (item.status === "reopened" && !item.reopenedAt) add("a reopened decision needs reopenedAt", ["reopenedAt"]);
      return;
    }
    case "message": {
      if (item.parentId && item.parentId === item.id) add("a message cannot be its own parent", ["parentId"]);
      return;
    }
    default:
      return;
  }
}

export const ItemSchema = z
  .discriminatedUnion("kind", [MessageSchema, TaskSchema, EvidenceSchema, DecisionSchema, CheckSchema])
  .superRefine((item, ctx) => {
    checkItemRules(item as Item, (message, path) => ctx.addIssue({ code: "custom", message, path }));
  });

// ---------- links ----------

export const LinkSchema = z
  .strictObject({
    id,
    roomId: id,
    fromId: id,
    toId: id,
    kind: z.enum(LINK_KINDS),
    author: AuthorSchema,
    createdAt: isoTime,
  })
  .refine((l) => l.fromId !== l.toId, { message: "an item cannot link to itself", path: ["toId"] });
export type Link = z.infer<typeof LinkSchema>;

// ---------- drafts: what a person or agent submits to create an item ----------

const sourceField = { source: SourceSchema.optional() };

export const MessageDraftSchema = z.strictObject({
  kind: z.literal("message"),
  body: nonBlank(MAX_TEXT),
  to: RecipientSchema.optional(),
  parentId: id.optional(),
  ...sourceField,
});
export const TaskDraftSchema = z.strictObject({
  kind: z.literal("task"),
  title: nonBlank(MAX_TITLE),
  body: nonBlank(MAX_TEXT).optional(),
  ...sourceField,
});
export const EvidenceDraftSchema = z.strictObject({
  kind: z.literal("evidence"),
  subtype: z.enum(EVIDENCE_SUBTYPES),
  body: nonBlank(MAX_TEXT),
  quote: nonBlank(2000).optional(),
  ...sourceField,
});
export const DecisionDraftSchema = z
  .strictObject({
    kind: z.literal("decision"),
    title: nonBlank(MAX_TITLE),
    options: z.array(
      z.strictObject({
        id: id.optional(),
        title: nonBlank(MAX_TITLE),
        summary: nonBlank(2000),
      }),
    ),
    ...sourceField,
  })
  .superRefine((d, ctx) => {
    const seen = new Set<string>();
    d.options.forEach((o, i) => {
      if (o.id && seen.has(o.id)) ctx.addIssue({ code: "custom", message: `duplicate option id "${o.id}"`, path: ["options", i, "id"] });
      if (o.id) seen.add(o.id);
    });
  });
export const CheckDraftSchema = z.strictObject({
  kind: z.literal("check"),
  decisionId: id,
  condition: nonBlank(2000),
  ownerPersonId: id,
  dueOn: dateOnly,
  ...sourceField,
});

export type ItemDraft =
  | z.infer<typeof MessageDraftSchema>
  | z.infer<typeof TaskDraftSchema>
  | z.infer<typeof EvidenceDraftSchema>
  | z.infer<typeof DecisionDraftSchema>
  | z.infer<typeof CheckDraftSchema>;

// ---------- validation helpers ----------

function formatPath(path: PropertyKey[]): string {
  let out = "";
  for (const p of path) {
    if (typeof p === "number") out += `[${p}]`;
    else out += out ? `.${String(p)}` : String(p);
  }
  return out;
}

export function formatIssues(error: z.ZodError, label?: string): string[] {
  return error.issues.map((i) => {
    const path = formatPath(i.path);
    const where = [label, path].filter(Boolean).join(".");
    let msg = i.message;
    if (i.code === "unrecognized_keys") msg = `unknown field(s): ${(i as { keys: string[] }).keys.join(", ")}`;
    return where ? `${where}: ${msg}` : msg;
  });
}

function run<T>(schema: z.ZodType<T>, input: unknown, label: string): Result<T> {
  const parsed = schema.safeParse(input);
  return parsed.success ? ok(parsed.data) : invalid(...formatIssues(parsed.error, label));
}

export const validateTeam = (x: unknown) => run<Team>(TeamSchema, x, "team");
export const validatePerson = (x: unknown) => run<Person>(PersonSchema, x, "person");
export const validateMembership = (x: unknown) => run<Membership>(MembershipSchema, x, "membership");
export const validateRoom = (x: unknown) => run<Room>(RoomSchema, x, "room");
export const validateRoomMember = (x: unknown) => run<RoomMember>(RoomMemberSchema, x, "roomMember");
export const validateAgent = (x: unknown) => run<Agent>(AgentSchema, x, "agent");
export const validateReadLink = (x: unknown) => run<ReadLink>(ReadLinkSchema, x, "readLink");
export const validateItem = (x: unknown) => run<Item>(ItemSchema as unknown as z.ZodType<Item>, x, "item");
export const validateLink = (x: unknown) => run<Link>(LinkSchema, x, "link");

/** Validate what a person or agent submits when posting a new item. */
export function validateDraft(x: unknown): Result<ItemDraft> {
  if (typeof x !== "object" || x === null || !("kind" in x)) {
    return invalid(`kind: required. Use one of: ${ITEM_KINDS.join(", ")}`);
  }
  const kind = (x as { kind: unknown }).kind;
  if (!ITEM_KINDS.includes(kind as ItemKind)) {
    return invalid(`kind: "${String(kind)}" is not valid. Use one of: ${ITEM_KINDS.join(", ")}`);
  }
  const schema = {
    message: MessageDraftSchema,
    task: TaskDraftSchema,
    evidence: EvidenceDraftSchema,
    decision: DecisionDraftSchema,
    check: CheckDraftSchema,
  }[kind as ItemKind] as z.ZodType<ItemDraft>;
  return run<ItemDraft>(schema, x, String(kind));
}

/** Format an item reference for people and agents: T-3, D-1, or kind:id. */
export function itemRef(item: Pick<Item, "kind" | "id"> & { number?: number }): string {
  if (item.kind === "task" && item.number) return `T-${item.number}`;
  if (item.kind === "decision" && item.number) return `D-${item.number}`;
  return `${item.kind}:${item.id}`;
}
