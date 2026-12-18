import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";

describe("Compare API", () => {
  it("compares 2 games", async () => {
    const response = await request(app)
      .get("/games/compare?ids=1,2")
      .expect(200);

    expect(response.body.count).toBe(2);
    expect(response.body.games).toHaveLength(2);
  });

  it("compares 4 games", async () => {
    const response = await request(app)
      .get("/games/compare?ids=1,2,3,4")
      .expect(200);

    expect(response.body.count).toBe(4);
    expect(response.body.games).toHaveLength(4);
  });

  it("preserves requested game order", async () => {
    const response = await request(app)
      .get("/games/compare?ids=3,1,2")
      .expect(200);

    expect(
      response.body.games.map(
        (game: { game_id: string }) => Number(game.game_id)
      )
    ).toEqual([3, 1, 2]);
  });

  it("rejects duplicate IDs", async () => {
    const response = await request(app)
      .get("/games/compare?ids=1,1")
      .expect(400);

    expect(response.body.error).toBe("DUPLICATE_IDS");
  });

  it("rejects fewer than 2 games", async () => {
    const response = await request(app)
      .get("/games/compare?ids=1")
      .expect(400);

    expect(response.body.error).toBe("INVALID_COUNT");
  });

  it("rejects more than 4 games", async () => {
    const response = await request(app)
      .get("/games/compare?ids=1,2,3,4,5")
      .expect(400);

    expect(response.body.error).toBe("INVALID_COUNT");
  });

  it("rejects invalid IDs", async () => {
    const response = await request(app)
      .get("/games/compare?ids=1,abc")
      .expect(400);

    expect(response.body.error).toBe("INVALID_IDS");
  });

  it("rejects missing games", async () => {
    const response = await request(app)
      .get("/games/compare?ids=1,999999999")
      .expect(400);

    expect(response.body.error).toBe("GAME_NOT_FOUND");
  });

  it("rejects missing ids parameter", async () => {
    const response = await request(app)
      .get("/games/compare")
      .expect(400);

    expect(response.body.error).toBe("INVALID_IDS");
  });
});
