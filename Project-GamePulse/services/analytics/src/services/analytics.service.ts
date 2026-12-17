import { env } from "../config/env.js";
import { TtlCache } from "../lib/cache.js";
import { AppError } from "../lib/errors.js";
import { isoTime, PRICE_ATTRIBUTION } from "../lib/format.js";
import * as discounts from "../repositories/discounts.repository.js";
import * as genres from "../repositories/genres.repository.js";
import * as overview from "../repositories/overview.repository.js";
import * as platforms from "../repositories/platforms.repository.js";
import * as prices from "../repositories/prices.repository.js";
import * as sources from "../repositories/sources.repository.js";
import { DEFAULT_TREND_DAYS, MAX_TREND_DAYS } from "../schemas/query.js";
import * as m from "./mappers.js";

export const cache = new TtlCache<unknown>(env.CACHE_TTL_SECONDS * 1000);

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  return cache.getOrLoad(key, load) as Promise<T>;
}

export function getOverview() {
  return cached("overview", async () => {
    const [kpi, top, rising, deals] = await Promise.all([
      overview.getKpis(),
      overview.getTopPlayers(10),
      overview.getRisingGenres(5),
      overview.getBestDeals(5),
    ]);
    const risingGenres = rising.map(m.mapRisingGenre);
    return {
      data: {
        kpis: {
          trackedGames: Number(kpi.trackedGames),
          totalCurrentPlayers: kpi.totalCurrentPlayers === null ? null : Number(kpi.totalCurrentPlayers),
          onSaleRatio: m.ratio(Number(kpi.onSale), Number(kpi.pricedGames)),
          gamesAtHistoricalLow: Number(kpi.atHistoricalLow),
        },
        topPlayers: top.map(m.mapTopPlayer),
        risingGenres,
        risingGenresInsufficientData: risingGenres.every((g) => g.insufficientData),
        bestDeals: deals.map(m.mapDeal),
      },
      meta: { dataAsOf: isoTime(kpi.dataAsOf), attribution: PRICE_ATTRIBUTION },
    };
  });
}

export function getGenreTrends(q: { taxonomy: string; from?: string; to?: string; genre?: string }) {
  return cached(`trends:${JSON.stringify(q)}`, async () => {
    const latest = await genres.getLatestTrendDate(q.taxonomy);
    let range: { from: string; to: string } | null;
    try {
      range = m.resolveRange(q.from, q.to, latest, DEFAULT_TREND_DAYS, MAX_TREND_DAYS);
    } catch (e) {
      throw new AppError(400, "VALIDATION_ERROR", (e as Error).message);
    }
    const rows = range ? await genres.getGenreTrends(q.taxonomy, range.from, range.to, q.genre) : [];
    return {
      data: m.groupTrends(rows),
      meta: {
        dataAsOf: latest ? `${latest}T00:00:00.000Z` : null,
        taxonomy: q.taxonomy,
        from: range?.from ?? null,
        to: range?.to ?? null,
      },
    };
  });
}

export function getPriceDistribution(q: { taxonomy: string; genre?: string }) {
  return cached(`prices:${JSON.stringify(q)}`, async () => {
    const [stats, buckets, asOf] = await Promise.all([
      prices.getGenrePriceStats(q.taxonomy, q.genre),
      prices.getPriceBuckets(),
      prices.getSummaryDataAsOf(),
    ]);
    if (q.genre && stats.length === 0) {
      throw new AppError(404, "GENRE_NOT_FOUND", `Genre '${q.genre}' not found`);
    }
    return {
      data: { genres: stats.map(m.mapGenrePriceStats), buckets: m.splitBuckets(buckets) },
      meta: {
        dataAsOf: isoTime(asOf),
        attribution: PRICE_ATTRIBUTION,
        note: "Genre stats use regular price of paid games; buckets cover all tracked games (current price).",
      },
    };
  });
}

export function getTopDiscounts(q: { limit: number; minDiscount: number }) {
  return cached(`discounts:${q.limit}:${q.minDiscount}`, async () => {
    const [rows, asOf] = await Promise.all([
      discounts.getTopDiscounts(q.limit, q.minDiscount),
      prices.getSummaryDataAsOf(),
    ]);
    return { data: rows.map(m.mapTopDiscount), meta: { dataAsOf: isoTime(asOf), attribution: PRICE_ATTRIBUTION } };
  });
}

export function getPlatforms() {
  return cached("platforms", async () => {
    const [plat, gap, asOf] = await Promise.all([
      platforms.getPlatformSummary(),
      platforms.getStorePriceGap(),
      prices.getSummaryDataAsOf(),
    ]);
    return {
      data: {
        platforms: plat.map((p) => ({
          code: p.platformCode,
          name: p.platformName,
          type: p.platformType,
          gamesCount: Number(p.gamesCount),
          sharePct: Number(p.sharePct),
        })),
        storePriceGap: gap.map((g) => ({
          storeName: g.storeName,
          gamesListed: Number(g.gamesListed),
          gamesCheaperThanSteam: Number(g.gamesCheaperThanSteam),
          pctCheaper: Number(g.pctCheaper),
          avgGapPct: g.avgGapPct === null ? null : Number(g.avgGapPct),
        })),
      },
      meta: { dataAsOf: isoTime(asOf), attribution: PRICE_ATTRIBUTION },
    };
  });
}

/** Trạng thái nguồn: cache ngắn hơn (60 s) để trang Data Sources gần thời gian thực. */
const statusCache = new TtlCache<unknown>(Math.min(env.CACHE_TTL_SECONDS, 60) * 1000);

export function getSourcesStatus() {
  return statusCache.getOrLoad("sources", async () => {
    const [src, metrics, runs] = await Promise.all([
      sources.getSourceStatus(),
      sources.getMetricCatalog(),
      sources.getRecentRuns(20),
    ]);
    const lastRun = runs[0]?.startedAt ?? null;
    return {
      data: {
        sources: src.map(m.mapSource),
        metrics: metrics.map((x) => ({
          metricCode: x.metricCode,
          name: x.name,
          label: x.label as "provided" | "derived" | "estimated",
          source: x.source,
          formula: x.formula,
          minData: x.minData,
        })),
        recentRuns: runs.map(m.mapRun),
      },
      meta: { dataAsOf: isoTime(lastRun) },
    };
  });
}

export async function health(): Promise<boolean> {
  try {
    await sources.ping();
    return true;
  } catch {
    return false;
  }
}
