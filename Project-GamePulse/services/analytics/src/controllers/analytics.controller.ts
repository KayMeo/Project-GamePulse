import type { Request, Response } from "express";
import { genreTrendsQuery, priceDistributionQuery, topDiscountsQuery } from "../schemas/query.js";
import * as svc from "../services/analytics.service.js";

const CACHE_HEADER = "public, max-age=300";

function send(res: Response, body: unknown, cacheControl = CACHE_HEADER): void {
  res.setHeader("Cache-Control", cacheControl);
  res.json(body);
}

export async function overview(_req: Request, res: Response) {
  send(res, await svc.getOverview());
}

export async function genreTrends(req: Request, res: Response) {
  send(res, await svc.getGenreTrends(genreTrendsQuery.parse(req.query)));
}

export async function priceDistribution(req: Request, res: Response) {
  send(res, await svc.getPriceDistribution(priceDistributionQuery.parse(req.query)));
}

export async function topDiscounts(req: Request, res: Response) {
  send(res, await svc.getTopDiscounts(topDiscountsQuery.parse(req.query)));
}

export async function platforms(_req: Request, res: Response) {
  send(res, await svc.getPlatforms());
}

export async function sourcesStatus(_req: Request, res: Response) {
  send(res, await svc.getSourcesStatus(), "public, max-age=60");
}

export async function health(_req: Request, res: Response) {
  const ok = await svc.health();
  res.setHeader("Cache-Control", "no-store");
  res.status(ok ? 200 : 503).json({
    status: ok ? "ok" : "error",
    service: "analytics",
    database: ok ? "connected" : "disconnected",
  });
}
