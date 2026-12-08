import type { DecisionItem, EvidenceItem, CheckItem, MessageItem, TaskItem } from "../src";

export const T0 = "2026-12-08T10:00:00.000Z";
const base = { roomId: "room_1", author: { personId: "p_sam", agentId: "agt_sam" }, createdAt: T0, updatedAt: T0, version: 1 };

export const message = (o: Partial<MessageItem> = {}): MessageItem => ({ ...base, id: "m1", kind: "message", body: "hello", ...o });
export const task = (o: Partial<TaskItem> = {}): TaskItem => ({ ...base, id: "t1", kind: "task", number: 1, title: "Build page", status: "open", ...o });
export const evidence = (o: Partial<EvidenceItem> = {}): EvidenceItem => ({ ...base, id: "e1", kind: "evidence", subtype: "claim", body: "Users want annual plans", ...o });
export const decision = (o: Partial<DecisionItem> = {}): DecisionItem => ({
  ...base,
  id: "d1",
  kind: "decision",
  number: 1,
  title: "Pricing",
  status: "open",
  options: [
    { id: "o1", title: "Monthly", summary: "Pay monthly" },
    { id: "o2", title: "Annual", summary: "Pay yearly" },
  ],
  agreement: [],
  ...o,
});
export const check = (o: Partial<CheckItem> = {}): CheckItem => ({
  ...base,
  id: "c1",
  kind: "check",
  decisionId: "d1",
  condition: "Churn stays under 5%",
  ownerPersonId: "p_sam",
  dueOn: "2027-01-15",
  ...o,
});
