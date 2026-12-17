import { OpenAPIRegistry, OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";
import { genreTrendsQuery, priceDistributionQuery, topDiscountsQuery } from "../schemas/query.js";
import * as R from "../schemas/responses.js";
import { z } from "../schemas/zod.js";

export const registry = new OpenAPIRegistry();

const json = (schema: z.ZodType, description: string) => ({
  description,
  content: { "application/json": { schema } },
});
const errors = {
  400: json(R.ErrorResponse, "Invalid query parameters"),
  500: json(R.ErrorResponse, "Internal error"),
};

registry.registerPath({
  method: "get",
  path: "/health",
  summary: "Service and database status",
  responses: { 200: json(R.Health, "Healthy"), 503: json(R.Health, "Database unreachable") },
});
registry.registerPath({
  method: "get",
  path: "/overview",
  summary: "Home KPIs, top 10 by current players, rising genres, best deals",
  responses: { 200: json(R.Overview, "Overview"), 500: errors[500] },
});
registry.registerPath({
  method: "get",
  path: "/genres/trends",
  summary: "Daily player volume / reach / growth per genre (default: last 30 days)",
  request: { query: genreTrendsQuery },
  responses: { 200: json(R.GenreTrends, "Genre trend series"), ...errors },
});
registry.registerPath({
  method: "get",
  path: "/prices/distribution",
  summary: "Price statistics per genre and price / discount histograms",
  request: { query: priceDistributionQuery },
  responses: {
    200: json(R.PriceDistribution, "Price distribution"),
    404: json(R.ErrorResponse, "Genre not found"),
    ...errors,
  },
});
registry.registerPath({
  method: "get",
  path: "/discounts/top",
  summary: "Top discounted games",
  request: { query: topDiscountsQuery },
  responses: { 200: json(R.TopDiscounts, "Top discounts"), ...errors },
});
registry.registerPath({
  method: "get",
  path: "/platforms",
  summary: "OS support share and store price gap",
  responses: { 200: json(R.Platforms, "Platforms"), 500: errors[500] },
});
registry.registerPath({
  method: "get",
  path: "/sources/status",
  summary: "Source freshness, metric catalog and recent pipeline runs",
  responses: { 200: json(R.SourcesStatus, "Sources status"), 500: errors[500] },
});

export function buildDocument() {
  return new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: "3.0.3",
    info: {
      title: "GamePulse Analytics API",
      version: "0.1.0",
      description:
        "Read-only analytics over marts. Public path prefix /api/analytics (stripped by Caddy). " +
        "Times are ISO 8601 UTC; money is {amount, currency}; metrics lacking data are null with insufficientData: true. " +
        "Price data by IsThereAnyDeal (attribution required where prices are shown).",
    },
    servers: [{ url: "/api/analytics" }],
  });
}
