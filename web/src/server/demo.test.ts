import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryStore, authenticateReadLinkToken, isPeopleOnly } from "@rooms/core";
import { buildRoomView, renderRoomMarkdown } from "@/lib/room-view";
import { ensureDemoRoom } from "./demo";
import { loadRoomSnapshot } from "./room-data";

afterEach(() => vi.unstubAllEnvs());

describe("demo room", () => {
  it("builds the launch plan room with the decision, evidence, task and a read link", async () => {
    const store = new MemoryStore();
    await ensureDemoRoom(store);
    const auth = await authenticateReadLinkToken(store, "demo");
    expect(auth.ok).toBe(true);
    if (!auth.ok) return;
    const room = (await store.getRoom(auth.value.roomId))!;
    expect(room.name).toBe("Launch plan");
    expect(isPeopleOnly(room)).toBe(false);

    const items = await store.listItems(room.id);
    const decision = items.find((i) => i.kind === "decision");
    expect(decision && decision.kind === "decision" && decision.status).toBe("decided");
    expect(decision && decision.kind === "decision" && decision.chosenOptionId).toBe("o_us");
    expect(decision && decision.kind === "decision" && decision.agreement.map((a) => `${a.personId}:${a.stance}`).sort()).toEqual([
      "p_demo_lee:concern",
      "p_demo_maya:agrees",
      "p_demo_theo:agrees",
    ]);
    expect(items.flatMap((i) => (i.kind === "evidence" ? [i.subtype] : [])).sort()).toEqual(["assumption", "claim", "claim", "claim", "question", "risk"]);
    const task = items.find((i) => i.kind === "task");
    expect(task && task.kind === "task" && task.status).toBe("claimed");
    expect(task && task.kind === "task" && task.claim?.by.agentId).toBe("agt_demo_sam_chatgpt");
    expect(items.some((i) => i.kind === "check")).toBe(true);

    const md = renderRoomMarkdown(buildRoomView(await loadRoomSnapshot(store, room)), "2026-12-10T00:00:00.000Z");
    expect(md).toContain("US first. EU six weeks later.");
    expect(md).toContain("Set up US payments");
  });

  it("is idempotent, also when runs overlap", async () => {
    const store = new MemoryStore();
    await Promise.all([ensureDemoRoom(store), ensureDemoRoom(store), ensureDemoRoom(store)]);
    await ensureDemoRoom(store);
    const items = await store.listItems("room_demo");
    expect(items.filter((i) => i.kind === "decision")).toHaveLength(1);
    expect(items.filter((i) => i.kind === "task")).toHaveLength(1);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(await store.listReadLinks("room_demo")).toHaveLength(1);
  });

  it("gives the demo people no way to sign in", async () => {
    const store = new MemoryStore();
    await ensureDemoRoom(store);
    for (const name of ["maya", "theo", "sam", "lee"]) {
      const p = await store.getPersonByEmail(`${name}@demo.invalid`);
      expect(p).not.toBeNull();
      expect(await store.getPasswordHash(p!.id)).toBeNull();
    }
  });

  it("is off unless the public site flag is set", async () => {
    vi.stubEnv("ROOMS_PUBLIC_SITE", "");
    const { loadReadLinkView } = await import("./read-link");
    expect(await loadReadLinkView("demo")).toBeNull();
  });
});
