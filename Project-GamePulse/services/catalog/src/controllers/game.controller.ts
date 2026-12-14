import type { Request, Response } from "express";
import { ZodError } from "zod";
import { discoverGames } from "../services/discovery.service.js";
import { getGameDetail } from "../services/game-detail.service.js";
import { getGameHistory } from "../services/game-history.service.js";
import { compareGames } from "../services/compare.service.js";

export async function getGames(req: Request, res: Response) {
  try {
    const result = await discoverGames(req.query);
    res.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json({
        error: "Invalid query parameters",
        details: error.issues,
      });
      return;
    }

    console.error("Discovery error:", error);
    res.status(500).json({
      error: "Internal server error",
    });
  }
}

export async function getGameById(
  req: Request,
  res: Response
) {
  try {
    const game = await getGameDetail(req.params.id);

    if (!game) {
      res.status(404).json({
        error: "Game not found",
      });
      return;
    }

    res.json({ data: game });
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json({
        error: "Invalid game ID",
        details: error.issues,
      });
      return;
    }

    console.error("Game Detail error:", error);
    res.status(500).json({
      error: "Internal server error",
    });
  }
}

export async function getHistory(
  req: Request,
  res: Response
) {
  try {
    const type = req.params.type;

    if (
      type !== "prices" &&
      type !== "players" &&
      type !== "reviews"
    ) {
      res.status(404).json({
        error: "Unknown history type",
      });
      return;
    }

    const result = await getGameHistory(req.params.id, type);

    if (!result) {
      res.status(404).json({
        error: "Game not found",
      });
      return;
    }

    res.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json({
        error: "Invalid game ID",
        details: error.issues,
      });
      return;
    }

    console.error("History error:", error);
    res.status(500).json({
      error: "Internal server error",
    });
  }
}

export async function getCompare(
  req: Request,
  res: Response
) {
  try {
    const result = await compareGames(req.query.ids);
    return res.json(result);
  } catch (error) {
    if (error instanceof Error) {
      const knownErrors = [
        "INVALID_IDS",
        "INVALID_COUNT",
        "DUPLICATE_IDS",
        "GAME_NOT_FOUND",
      ];

      if (knownErrors.includes(error.message)) {
        return res.status(400).json({
          error: error.message,
        });
      }
    }

    console.error("Compare error:", error);

    return res.status(500).json({
      error: "INTERNAL_SERVER_ERROR",
    });
  }
}
