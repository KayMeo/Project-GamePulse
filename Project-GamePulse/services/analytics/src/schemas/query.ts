import { z } from "./zod.js";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), "invalid date");

export const genreTrendsQuery = z
  .object({
    taxonomy: z.enum(["steam", "igdb"]).default("steam"),
    from: isoDate.optional(),
    to: isoDate.optional(),
    genre: z.string().trim().min(1).max(100).optional().openapi({ description: "Genre name filter" }),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: "from must be <= to", path: ["from"] })
  .openapi("GenreTrendsQuery");

export const priceDistributionQuery = z
  .object({
    genre: z.string().trim().min(1).max(100).optional(),
    taxonomy: z.enum(["steam", "igdb"]).default("steam"),
  })
  .openapi("PriceDistributionQuery");

export const topDiscountsQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    minDiscount: z.coerce.number().int().min(0).max(100).default(0),
  })
  .openapi("TopDiscountsQuery");

export const MAX_TREND_DAYS = 366;
export const DEFAULT_TREND_DAYS = 30;
