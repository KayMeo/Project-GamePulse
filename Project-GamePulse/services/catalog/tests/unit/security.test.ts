import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  createCorsMiddleware,
  createRateLimiter,
  securityHeaders,
} from "../../src/middleware/security.js";

describe("security middleware", () => {
  it("sets security headers and enforces CORS allow-list", async () => {
    const testApp = express();
    testApp.use(securityHeaders);
    testApp.use(createCorsMiddleware("https://gamepulse.example"));
    testApp.get("/ping", (_req, res) => res.json({ ok: true }));

    const allowed = await request(testApp)
      .get("/ping")
      .set("Origin", "https://gamepulse.example")
      .expect(200);

    expect(allowed.headers["x-content-type-options"]).toBe("nosniff");
    expect(allowed.headers["x-frame-options"]).toBe("DENY");
    expect(allowed.headers["access-control-allow-origin"]).toBe(
      "https://gamepulse.example"
    );

    const blocked = await request(testApp)
      .get("/ping")
      .set("Origin", "https://evil.example")
      .expect(200);

    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rate limits after max requests and skips /health", async () => {
    const testApp = express();
    testApp.use(createRateLimiter(2, 60_000));
    testApp.get("/games", (_req, res) => res.json({ ok: true }));
    testApp.get("/health", (_req, res) => res.json({ status: "ok" }));

    await request(testApp).get("/games").expect(200);
    await request(testApp).get("/games").expect(200);
    const limited = await request(testApp).get("/games").expect(429);

    expect(limited.body.error.code).toBe("RATE_LIMITED");
    await request(testApp).get("/health").expect(200);
  });
});
