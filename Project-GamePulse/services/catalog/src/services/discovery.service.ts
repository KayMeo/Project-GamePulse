import { z } from "zod";
import { findGames } from "../repositories/game.repository.js";

const discoverySchema = z.object({
  search: z.string().trim().max(200).optional(),
  genre: z.string().trim().max(100).optional(),
  free: z.enum(["true", "false"]).optional(),
  sort: z.enum([
    "name", "players", "rating", "discount",
    "price_asc", "price_desc", "newest"
  ]).default("name"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function discoverGames(query: unknown) {
  const input = discoverySchema.parse(query);

  return findGames({
    search: input.search,
    genre: input.genre,
    free: input.free === undefined
      ? undefined
      : input.free === "true",
    sort: input.sort,
    page: input.page,
    limit: input.limit,
  });
}
