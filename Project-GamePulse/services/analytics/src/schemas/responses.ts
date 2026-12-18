import { z } from "./zod.js";

export const Money = z.object({ amount: z.number(), currency: z.string() }).nullable().openapi("Money");

export const Attribution = z
  .object({ text: z.string(), url: z.string() })
  .openapi("Attribution", { description: "Required attribution for price data (ITAD terms)" });

export const Meta = z
  .object({
    dataAsOf: z.string().nullable().openapi({ description: "ISO 8601 UTC time of the data" }),
    attribution: Attribution.optional(),
  })
  .openapi("Meta");

export const ErrorResponse = z
  .object({ error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }) })
  .openapi("ErrorResponse");

export const Health = z
  .object({ status: z.enum(["ok", "error"]), service: z.literal("analytics"), database: z.enum(["connected", "disconnected"]) })
  .openapi("Health");

const nullableNum = z.number().nullable();

export const Overview = z
  .object({
    data: z.object({
      kpis: z.object({
        trackedGames: z.number(),
        totalCurrentPlayers: nullableNum,
        onSaleRatio: nullableNum.openapi({ description: "Share of priced games on sale, 0..1" }),
        gamesAtHistoricalLow: z.number(),
      }),
      topPlayers: z.array(
        z.object({
          gameId: z.number(),
          name: z.string(),
          slug: z.string(),
          headerImageUrl: z.string().nullable(),
          currentPlayers: nullableNum,
          playerGrowth7d: nullableNum,
          insufficientData: z.boolean(),
        }),
      ),
      risingGenres: z.array(
        z.object({
          genreId: z.number(),
          name: z.string(),
          playerVolume: nullableNum,
          growth7d: nullableNum,
          insufficientData: z.boolean(),
        }),
      ),
      risingGenresInsufficientData: z.boolean(),
      bestDeals: z.array(
        z.object({
          gameId: z.number(),
          name: z.string(),
          price: Money,
          regularPrice: Money,
          discountPct: z.number(),
          isAtHistoricalLow: z.boolean().nullable(),
        }),
      ),
    }),
    meta: Meta,
  })
  .openapi("Overview");

export const GenreTrends = z
  .object({
    data: z.array(
      z.object({
        genreId: z.number(),
        genreName: z.string(),
        points: z.array(
          z.object({
            date: z.string(),
            gamesCount: z.number(),
            playerVolume: nullableNum,
            playerReach: nullableNum,
            medianGamePlayers: nullableNum,
            growth7d: nullableNum,
            insufficientData: z.boolean(),
          }),
        ),
      }),
    ),
    meta: Meta.extend({ taxonomy: z.string(), from: z.string().nullable(), to: z.string().nullable() }),
  })
  .openapi("GenreTrends");

const GenrePriceStats = z.object({
  taxonomy: z.string(),
  genreName: z.string(),
  gamesCount: z.number(),
  paidGamesCount: z.number(),
  priceMin: Money,
  priceP25: Money,
  priceMedian: Money,
  priceP75: Money,
  priceMax: Money,
  onSaleCount: z.number(),
  avgDiscountOnSale: nullableNum,
  medianPositiveRatio: nullableNum,
});

const Bucket = z.object({ label: z.string(), min: z.number(), max: nullableNum, gamesCount: z.number() });

export const PriceDistribution = z
  .object({
    data: z.object({
      genres: z.array(GenrePriceStats),
      buckets: z.object({ price: z.array(Bucket), discount: z.array(Bucket) }),
    }),
    meta: Meta.extend({ note: z.string() }),
  })
  .openapi("PriceDistribution");

export const TopDiscounts = z
  .object({
    data: z.array(
      z.object({
        rank: z.number(),
        gameId: z.number(),
        name: z.string(),
        storeName: z.string(),
        price: Money,
        regularPrice: Money,
        discountPct: z.number(),
        historicalLow: Money,
        isAtHistoricalLow: z.boolean().nullable(),
        reviewPositiveRatio: nullableNum,
      }),
    ),
    meta: Meta,
  })
  .openapi("TopDiscounts");

export const Platforms = z
  .object({
    data: z.object({
      platforms: z.array(
        z.object({ code: z.string(), name: z.string(), type: z.string(), gamesCount: z.number(), sharePct: z.number() }),
      ),
      storePriceGap: z.array(
        z.object({
          storeName: z.string(),
          gamesListed: z.number(),
          gamesCheaperThanSteam: z.number(),
          pctCheaper: z.number(),
          avgGapPct: nullableNum,
        }),
      ),
    }),
    meta: Meta,
  })
  .openapi("Platforms");

export const SourcesStatus = z
  .object({
    data: z.object({
      sources: z.array(
        z.object({
          source: z.string(),
          status: z.enum(["ok", "stale", "failing"]),
          lastSuccessAt: z.string().nullable(),
          freshnessThresholdHours: z.number(),
          recordsLastRun: nullableNum,
          matchRate: nullableNum,
          dqTestsPassed: nullableNum,
          dqTestsFailed: nullableNum,
        }),
      ),
      metrics: z.array(
        z.object({
          metricCode: z.string(),
          name: z.string(),
          label: z.enum(["provided", "derived", "estimated"]),
          source: z.string().nullable(),
          formula: z.string().nullable(),
          minData: z.string().nullable(),
        }),
      ),
      recentRuns: z.array(
        z.object({
          runId: z.string(),
          flowName: z.string(),
          source: z.string().nullable(),
          status: z.string(),
          startedAt: z.string().nullable(),
          finishedAt: z.string().nullable(),
          recordsFetched: nullableNum,
          recordsLoaded: nullableNum,
          errorCount: z.number(),
        }),
      ),
    }),
    meta: Meta,
  })
  .openapi("SourcesStatus");
