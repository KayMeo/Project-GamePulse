import { Router } from "express";
import {
  getGames,
  getGameById,
  getHistory,
  getCompare,
} from "../controllers/game.controller.js";

export const gameRouter = Router();

gameRouter.get("/", getGames);
gameRouter.get("/compare", getCompare);
gameRouter.get("/:id", getGameById);
gameRouter.get("/:id/:type", getHistory);