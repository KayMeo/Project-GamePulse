import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";

describe("Discovery API", () => {
  it("GET /games returns paginated results", async () => {
    const response = await request(app)
      .get("/games")
      .expect(200);

    expect(response.body).toBeDefined();
    expect(response.body).toHaveProperty("data");
    expect(Array.isArray(response.body.data)).toBe(true);
  });

  it("supports searching games by name", async () => {
    const response = await request(app)
      .get("/games")
      .query({ search: "Test RPG Alpha" })
      .expect(200);

    expect(response.body.data.length).toBeGreaterThan(0);

    expect(
      response.body.data.some(
        (game: { name: string }) =>
          game.name === "Test RPG Alpha"
      )
    ).toBe(true);
  });

  it("supports pagination", async () => {
    const response = await request(app)
      .get("/games")
      .query({ page: 1, limit: 2 })
      .expect(200);

    expect(response.body.data.length).toBeLessThanOrEqual(2);
  });

  it("supports sorting by price ascending", async () => {
    const response = await request(app)
      .get("/games")
      .query({ sort: "price_asc" })
      .expect(200);

    const prices = response.body.data
      .map((game: { current_price: string | null }) =>
        game.current_price === null
          ? null
          : Number(game.current_price)
      )
      .filter((price: number | null): price is number =>
        price !== null
      );

    for (let i = 1; i < prices.length; i++) {
      expect(prices[i]).toBeGreaterThanOrEqual(prices[i - 1]);
    }
  });

  it("rejects invalid pagination", async () => {
    await request(app)
      .get("/games")
      .query({ page: -1 })
      .expect(400);
  });
});
