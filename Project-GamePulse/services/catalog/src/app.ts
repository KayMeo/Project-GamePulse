import express from "express";
import { pool } from "./db/client.js";
import {
  createCorsMiddleware,
  createRateLimiter,
  securityHeaders,
} from "./middleware/security.js";
import { gameRouter } from "./routes/game.routes.js";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(securityHeaders);
app.use(createCorsMiddleware(process.env.CORS_ORIGIN ?? ""));
app.use(createRateLimiter(Number(process.env.RATE_LIMIT_MAX || 120)));
app.use(express.json({ limit: "64kb" }));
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
