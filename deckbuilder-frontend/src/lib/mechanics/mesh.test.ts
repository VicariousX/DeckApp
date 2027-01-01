import { describe, expect, it } from "vitest";
import { mechanicById } from "./catalog";
import { EVENTS, HANDED, PARTS } from "./mesh";

describe("the mechanics mesh", () => {
  const events = new Map(EVENTS.map(([id, name, type]) => [id, { name, type }]));
  const parts = [...PARTS.values()];

  it("only names mechanics and events there are", () => {
    for (const [id, part] of PARTS) {
      expect(mechanicById(id), id).toBeDefined();
      for (const at of [...part.makes, ...part.benefits, ...part.wants]) expect(events.has(at) || mechanicById(at), `${id}: ${at}`).toBeTruthy();
    }
    for (const id of HANDED) expect(events.has(id), id).toBe(true);
  });

  it("has something on both sides of every event", () => {
    for (const [id, { type }] of events) {
      expect(type || parts.some((part) => part.makes.includes(id)), `${id} is made`).toBeTruthy();
      expect(parts.some((part) => part.benefits.includes(id) || part.wants.includes(id)), `${id} helps`).toBe(true);
    }
  });
});
