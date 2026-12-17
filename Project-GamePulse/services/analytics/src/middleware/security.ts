import type { NextFunction, Request, Response } from "express";
import { errorBody } from "../lib/errors.js";

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
}

export function cors(allowedRaw: string) {
  const allowed = new Set(allowedRaw.split(",").map((s) => s.trim()).filter(Boolean));
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    if (origin && allowed.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Request-Id");
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  };
}

/** Giới hạn đơn giản theo IP, cửa sổ cố định (1 tiến trình). */
export function rateLimit(max: number, windowMs = 60_000, now: () => number = Date.now) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.path === "/health") return next();
    const t = now();
    const key = req.ip ?? "unknown";
    const entry = hits.get(key);
    if (!entry || t >= entry.resetAt) {
      if (hits.size > 10_000) hits.clear();
      hits.set(key, { count: 1, resetAt: t + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - t) / 1000)));
      res.status(429).json(errorBody("RATE_LIMITED", "Too many requests", req.id));
      return;
    }
    next();
  };
}
