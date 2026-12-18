import { z } from "zod";
import { findGameById } from "../repositories/game.repository.js";

const gameIdSchema = z.coerce
  .number()
  .int()
  .positive()
  .safe();

export async function getGameDetail(id: unknown) {
  const gameId = gameIdSchema.parse(id);

  return findGameById(String(gameId));
}
