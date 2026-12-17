import { describe, expect, it } from "vitest";
import {
  groupTrends,
  mapDeal,
  mapRun,
  mapSource,
  mapTopDiscount,
  mapTopPlayer,
  ratio,
  resolveRange,
  splitBuckets,
} from "../../src/services/mappers.js";
import { isoDate, isoTime, money } from "../../src/lib/format.js";

describe("format", () => {
  it("money uses {amount, currency} and null when missing", () => {
    expect(money(19.99, "USD ")).toEqual({ amount: 19.99, currency: "USD" });
    expect(money(null, "USD")).toBeNull();
    expect(money(0, "USD")).toEqual({ amount: 0, currency: "USD" });
  });
  it("dates are ISO", () => {
    expect(isoDate("2026-12-17")).toBe("2026-12-17");
    expect(isoTime(new Date("2026-12-17T05:05:00Z"))).toBe("2026-12-17T05:05:00.000Z");
    expect(isoTime(null)).toBeNull();
  });
});

describe("mappers", () => {
  it("top player flags insufficient data when growth is null", () => {
    const p = mapTopPlayer({ gameId: "730", name: "CS2", slug: "cs2", headerImageUrl: null, currentPlayers: "900", playerGrowth7d: null });
    expect(p).toMatchObject({ gameId: 730, currentPlayers: 900, playerGrowth7d: null, insufficientData: true });
    expect(mapTopPlayer({ gameId: 1, name: "a", slug: "a", playerGrowth7d: "0.125" }).insufficientData).toBe(false);
  });
  it("deal and discount money fields", () => {
    const d = mapDeal({ gameId: 1, name: "x", currency: "USD", currentPrice: "4.99", regularPrice: "19.99", discountPct: 75 });
    expect(d.price).toEqual({ amount: 4.99, currency: "USD" });
    const t = mapTopDiscount({ rank: 1, gameId: 1, name: "x", storeName: "Steam", currency: "USD", currentPrice: 1, regularPrice: 2, discountPct: 50, historicalLow: null });
    expect(t.historicalLow).toBeNull();
  });
  it("groups trend rows by genre keeping order", () => {
    const rows = [
      { genreId: 3, genreName: "RPG", date: "2026-12-16", gamesCount: 2, playerVolume: 10, playerReach: 0.5, medianGamePlayers: 5, growth7d: null },
      { genreId: 3, genreName: "RPG", date: "2026-12-17", gamesCount: 2, playerVolume: 12, playerReach: 0.5, medianGamePlayers: 6, growth7d: 0.2 },
      { genreId: 1, genreName: "Action", date: "2026-12-17", gamesCount: 1, playerVolume: 1, playerReach: 0.1, medianGamePlayers: 1, growth7d: null },
    ];
    const g = groupTrends(rows);
    expect(g).toHaveLength(2);
    expect(g[0]?.points.map((p) => p.insufficientData)).toEqual([true, false]);
  });
  it("splits buckets by type", () => {
    const b = splitBuckets([
      { bucketType: "price", bucketLabel: "Free", bucketMin: 0, bucketMax: 0, gamesCount: 3 },
      { bucketType: "discount", bucketLabel: "75–100%", bucketMin: 75, bucketMax: null, gamesCount: 1 },
    ]);
    expect(b.price).toHaveLength(1);
    expect(b.discount[0]).toEqual({ label: "75–100%", min: 75, max: null, gamesCount: 1 });
  });
  it("source and run mapping", () => {
    expect(mapSource({ source: "itad", status: "ok", lastSuccessAt: new Date("2026-12-17T00:00:00Z"), freshnessThresholdHours: "36", matchRate: "1.0000" }))
      .toMatchObject({ freshnessThresholdHours: 36, matchRate: 1, lastSuccessAt: "2026-12-17T00:00:00.000Z" });
    expect(mapRun({ runId: "r", flowName: "f", status: "success", errorCount: 0 }).source).toBeNull();
  });
  it("ratio", () => {
    expect(ratio(1, 3)).toBe(0.3333);
    expect(ratio(1, 0)).toBeNull();
  });
});

describe("resolveRange", () => {
  it("defaults to 30 days ending at latest date", () => {
    expect(resolveRange(undefined, undefined, "2026-12-17", 30, 366)).toEqual({ from: "2026-11-18", to: "2026-12-17" });
  });
  it("returns null without data", () => {
    expect(resolveRange(undefined, undefined, null, 30, 366)).toBeNull();
  });
  it("rejects ranges longer than max", () => {
    expect(() => resolveRange("2024-01-01", "2026-01-01", null, 30, 366)).toThrow(RangeError);
  });
});
