import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";

describe("Game History API", () => {
  for (const type of ["prices", "players", "reviews"]) {
    it(`returns ${type} history`, async () => {
      const response = await request(app)
        .get(`/games/1/${type}`)
        .expect(200);

      expect(response.body.game_id).toBe(1);
      expect(response.body.type).toBe(type);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);
      if (type === "reviews") {
        for (const entry of response.body.data) {
          expect(entry.snapshot_date)
            .toMatch(/^\d{4}-\d{2}-\d{2}$/);
        }
      }
    });
  }

  it("returns 404 for missing game", async () => {
    await request(app)
      .get("/games/999999999/prices")
      .expect(404);
  });

  it("returns 404 for unsupported history type", async () => {
    await request(app)
      .get("/games/1/unknown")
      .expect(404);
  });

  it("rejects invalid game ID", async () => {
    await request(app)
      .get("/games/abc/prices")
      .expect(400);
  });
});
