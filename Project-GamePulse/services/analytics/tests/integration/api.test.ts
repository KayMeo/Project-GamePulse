// Chạy với Postgres local đã có marts (dbt build). Không có DB → bỏ qua.
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

const { app } = await import("../../src/app.js");
let dbUp = false;

beforeAll(async () => {
  const res = await request(app).get("/health");
  dbUp = res.status === 200;
});

describe("analytics API (local database)", () => {
  it("GET /health", async (ctx) => {
    if (!dbUp) ctx.skip();
    const res = await request(app).get("/health").expect(200);
    expect(res.body).toEqual({ status: "ok", service: "analytics", database: "connected" });
  });

  it("GET /overview has KPIs, top 10 and ITAD attribution", async (ctx) => {
    if (!dbUp) ctx.skip();
    const res = await request(app).get("/overview").expect(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=300");
    const { kpis, topPlayers, bestDeals } = res.body.data;
    expect(kpis.trackedGames).toBeGreaterThan(0);
    expect(topPlayers.length).toBeLessThanOrEqual(10);
    for (const p of topPlayers) expect(p.insufficientData).toBe(p.playerGrowth7d === null);
    for (const d of bestDeals) expect(d.price).toHaveProperty("currency");
    expect(res.body.meta.attribution.text).toBe("Price data by IsThereAnyDeal");
    expect(res.body.meta.dataAsOf).toMatch(/Z$/);
  });

  it("GET /genres/trends returns series per genre", async (ctx) => {
    if (!dbUp) ctx.skip();
    const res = await request(app).get("/genres/trends").expect(200);
    expect(res.body.meta.taxonomy).toBe("steam");
    for (const g of res.body.data) {
      for (const p of g.points) {
        expect(p.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        if (p.playerReach !== null) expect(p.playerReach).toBeLessThanOrEqual(1);
      }
    }
  });

  it("GET /prices/distribution with and without genre", async (ctx) => {
    if (!dbUp) ctx.skip();
    const all = await request(app).get("/prices/distribution").expect(200);
    expect(all.body.data.buckets.price.length).toBeGreaterThan(0);
    const name = all.body.data.genres[0]?.genreName;
    if (name) {
      const one = await request(app).get(`/prices/distribution?genre=${encodeURIComponent(name)}`).expect(200);
      expect(one.body.data.genres).toHaveLength(1);
    }
    const missing = await request(app).get("/prices/distribution?genre=NoSuchGenreXyz").expect(404);
    expect(missing.body.error.code).toBe("GENRE_NOT_FOUND");
  });

  it("GET /discounts/top respects limit and minDiscount", async (ctx) => {
    if (!dbUp) ctx.skip();
    const res = await request(app).get("/discounts/top?limit=5&minDiscount=50").expect(200);
    expect(res.body.data.length).toBeLessThanOrEqual(5);
    for (const d of res.body.data) expect(d.discountPct).toBeGreaterThanOrEqual(50);
  });

  it("GET /platforms", async (ctx) => {
    if (!dbUp) ctx.skip();
    const res = await request(app).get("/platforms").expect(200);
    expect(res.body.data.platforms.map((p: { code: string }) => p.code)).toContain("windows");
  });

  it("GET /sources/status lists sources, metrics and runs without error samples", async (ctx) => {
    if (!dbUp) ctx.skip();
    const res = await request(app).get("/sources/status").expect(200);
    expect(res.body.data.sources.length).toBeGreaterThan(0);
    expect(res.body.data.metrics.length).toBeGreaterThan(0);
    for (const r of res.body.data.recentRuns) expect(r).not.toHaveProperty("errorSample");
  });
});
