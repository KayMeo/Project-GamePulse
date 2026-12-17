// Các lỗi được xử lý trước khi chạm DB: không cần Postgres.
import request from "supertest";
import { describe, expect, it } from "vitest";

process.env.DATABASE_URL_ANALYTICS ??= "postgres://nobody:none@127.0.0.1:1/none";
const { app } = await import("../../src/app.js");

describe("app (no database)", () => {
  it("404 uses the standard error shape and echoes request id", async () => {
    const res = await request(app).get("/nope").set("X-Request-Id", "abc-123").expect(404);
    expect(res.body).toEqual({ error: { code: "NOT_FOUND", message: "Route GET /nope not found", requestId: "abc-123" } });
    expect(res.headers["x-request-id"]).toBe("abc-123");
  });
  it("rejects invalid query with 400 VALIDATION_ERROR", async () => {
    const res = await request(app).get("/discounts/top?limit=500").expect(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(typeof res.body.error.requestId).toBe("string");
    const bad = await request(app).get("/genres/trends?from=2026-12-10&to=2026-12-01").expect(400);
    expect(bad.body.error.message).toMatch(/from/);
  });
  it("ignores unsafe incoming request ids", async () => {
    const res = await request(app).get("/nope").set("X-Request-Id", "<script>").expect(404);
    expect(res.body.error.requestId).not.toBe("<script>");
  });
  it("sets security headers", async () => {
    const res = await request(app).get("/nope");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});
