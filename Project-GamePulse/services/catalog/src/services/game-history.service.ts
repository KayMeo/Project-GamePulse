import { z } from "zod";
import {
  findGameById,
  findPriceHistory,
  findPlayerHistory,
  findReviewHistory,
} from "../repositories/game.repository.js";

const idSchema = z.coerce.number().int().positive().safe();

type HistoryType = "prices" | "players" | "reviews";

export async function getGameHistory(
  id: unknown,
  type: HistoryType
) {
  const gameId = idSchema.parse(id);
  const game = await findGameById(String(gameId));

  if (!game) return null;

  const queries = {
    prices: findPriceHistory,
    players: findPlayerHistory,
    reviews: findReviewHistory,
  };

  return {
    game_id: gameId,
    type,
    data: await queries[type](gameId),
  };
}
