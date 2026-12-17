
import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";

describe("Game Detail API", () => {
  
  it("returns an existing game", async () => {
    const response = await request(app)
        .get("/games/1")
        .expect(200);

    expect(Number(response.body.data.game_id)).toBe(1);
    expect(response.body.data.name).toBe("Test RPG Alpha");
    expect(response.body.data.steam_appid).toBe(900001);
    expect(response.body.data.release_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });


  it("returns 404 for a missing game", async () => {
    await request(app)
      .get("/games/999999999")
      .expect(404);
  });

  it("rejects invalid game ID", async () => {
    await request(app)
      .get("/games/abc")
      .expect(400);
  });

  it("rejects negative game ID", async () => {
    await request(app)
      .get("/games/-1")
      .expect(400);
  });
});
