import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FLOOR_SIZE,
  ROOM_ICON_KEYS,
  ROOM_PLATES,
  pickRoomIcon,
  pickRoomPlate,
  suggestRoomIcons,
} from "./room-identity.ts";

test("there are 24 icons and 12 plates", () => {
  assert.equal(ROOM_ICON_KEYS.length, 24);
  assert.equal(new Set(ROOM_PLATES.map((p) => p.id)).size, 12);
});

test("pickRoomIcon follows words in the name and is stable", () => {
  assert.equal(pickRoomIcon("EU billing"), "coin");
  assert.equal(pickRoomIcon("Hiring"), "personplus");
  assert.equal(pickRoomIcon("Pro launch"), "flag");
  assert.equal(pickRoomIcon("Onboarding"), "door");
  assert.equal(pickRoomIcon("Leads"), "lock");
  assert.equal(pickRoomIcon("Zebra"), pickRoomIcon("Zebra"));
  assert.equal(pickRoomIcon("  EU BILLING "), "coin");
  assert.ok(ROOM_ICON_KEYS.includes(pickRoomIcon("Zebra")));
});

test("suggestRoomIcons gives five distinct icons, best first", () => {
  const s = suggestRoomIcons("EU billing");
  assert.equal(s.length, 5);
  assert.equal(new Set(s).size, 5);
  assert.equal(s[0], "coin");
  assert.deepEqual(s, suggestRoomIcons("EU billing"));
  const odd = suggestRoomIcons("Zebra");
  assert.equal(odd.length, 5);
  assert.equal(odd[0], pickRoomIcon("Zebra"));
});

test("suggestRoomIcons keeps an outside pick visible and leaves inside picks alone", () => {
  const base = suggestRoomIcons("EU billing");
  assert.deepEqual(suggestRoomIcons("EU billing", base[2]), base);
  const outside = ROOM_ICON_KEYS.find((k) => !base.includes(k))!;
  const withOwn = suggestRoomIcons("EU billing", outside);
  assert.equal(withOwn.length, 5);
  assert.equal(withOwn[0], outside);
});

test("pickRoomPlate is stable for the same name and floor", () => {
  assert.equal(pickRoomPlate("Pro launch", []).id, pickRoomPlate("Pro launch", []).id);
});

test("pickRoomPlate never repeats a plate on a floor of 12", () => {
  const names = Array.from({ length: FLOOR_SIZE }, (_, i) => (i % 3 === 0 ? "Hiring" : `Room ${i}`));
  const used: string[] = [];
  for (const n of names) {
    const p = pickRoomPlate(n, used);
    assert.ok(!used.includes(p.id), `${p.id} repeated`);
    used.push(p.id);
  }
  assert.equal(new Set(used).size, FLOOR_SIZE);
});

test("pickRoomPlate repeats only when the floor is full", () => {
  const all = ROOM_PLATES.map((p) => p.id);
  const p = pickRoomPlate("Thirteenth", all);
  assert.ok(all.includes(p.id));
});
