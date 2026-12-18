import { z } from "zod";
import { findGamesByIds } from "../repositories/game.repository.js";

const gameIdSchema = z.coerce.number().int().positive().safe();

export async function compareGames(rawIds: unknown) {
  if (typeof rawIds !== "string") {
    throw new Error("INVALID_IDS");
  }

  const parts = rawIds.split(",");

  if (parts.length < 2 || parts.length > 4) {
    throw new Error("INVALID_COUNT");
  }

  const ids = parts.map((part) => {
    const value = part.trim();

    if (!/^\d+$/.test(value)) {
      throw new Error("INVALID_IDS");
    }

    const result = gameIdSchema.safeParse(value);

    if (!result.success) {
      throw new Error("INVALID_IDS");
    }

    return result.data;
  });

  if (new Set(ids).size !== ids.length) {
    throw new Error("DUPLICATE_IDS");
  }

  const games = await findGamesByIds(ids);

  if (games.length !== ids.length) {
    throw new Error("GAME_NOT_FOUND");
  }

  const gameMap = new Map(
    games.map((game) => [Number(game.game_id), game])
  );

  return {
    count: ids.length,
    games: ids.map((id) => gameMap.get(id)),
  };
}
