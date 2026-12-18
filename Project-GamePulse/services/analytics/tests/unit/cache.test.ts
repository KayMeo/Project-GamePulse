import { describe, expect, it } from "vitest";
import { TtlCache } from "../../src/lib/cache.js";

describe("TtlCache", () => {
  it("expires entries after ttl", () => {
    let t = 0;
    const c = new TtlCache<number>(1000, 10, () => t);
    c.set("a", 1);
    expect(c.get("a")).toBe(1);
    t = 1000;
    expect(c.get("a")).toBeUndefined();
  });
  it("loads once while fresh", async () => {
    let calls = 0;
    const c = new TtlCache<number>(60_000);
    const load = async () => ++calls;
    expect(await c.getOrLoad("k", load)).toBe(1);
    expect(await c.getOrLoad("k", load)).toBe(1);
    expect(calls).toBe(1);
  });
  it("evicts oldest when full and ttl 0 disables caching", () => {
    const c = new TtlCache<number>(60_000, 2);
    c.set("a", 1);
    c.set("b", 2);
    c.set("c", 3);
    expect(c.get("a")).toBeUndefined();
    const off = new TtlCache<number>(0);
    off.set("x", 1);
    expect(off.get("x")).toBeUndefined();
  });
});
