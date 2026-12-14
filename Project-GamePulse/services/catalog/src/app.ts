import express from "express";
import { pool } from "./db/client.js";
import { gameRouter } from "./routes/game.routes.js";

export const app = express();

app.use(express.json());
app.use("/games", gameRouter);

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "ok",
      service: "catalog",
      database: "connected",
    });
  } catch {
    res.status(503).json({
      status: "error",
      service: "catalog",
      database: "disconnected",
    });
  }
});
