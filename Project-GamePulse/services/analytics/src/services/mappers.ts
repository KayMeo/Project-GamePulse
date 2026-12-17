// Hàm thuần: dòng DB → định dạng API (camelCase, tiền {amount, currency}, insufficientData).
import { isoDate, isoTime, money, num } from "../lib/format.js";

type Row = Record<string, unknown>;
const USD = "USD";

export function mapTopPlayer(r: Row) {
  const growth = num(r.playerGrowth7d);
  return {
    gameId: Number(r.gameId),
    name: String(r.name),
    slug: String(r.slug),
    headerImageUrl: (r.headerImageUrl as string | null) ?? null,
    currentPlayers: num(r.currentPlayers),
    playerGrowth7d: growth,
    insufficientData: growth === null,
  };
}

export function mapRisingGenre(r: Row) {
  const growth = num(r.growth7d);
  return {
    genreId: Number(r.genreId),
    name: String(r.genreName),
    playerVolume: num(r.playerVolume),
    growth7d: growth,
    insufficientData: growth === null,
  };
}

export function mapDeal(r: Row) {
  const cur = (r.currency as string | null) ?? USD;
  return {
    gameId: Number(r.gameId),
    name: String(r.name),
    price: money(num(r.currentPrice), cur),
    regularPrice: money(num(r.regularPrice), cur),
    discountPct: Number(r.discountPct),
    isAtHistoricalLow: (r.isAtHistoricalLow as boolean | null) ?? null,
  };
}

export function mapTopDiscount(r: Row) {
  const cur = (r.currency as string | null) ?? USD;
  return {
    rank: Number(r.rank),
    gameId: Number(r.gameId),
    name: String(r.name),
    storeName: String(r.storeName),
    price: money(num(r.currentPrice), cur),
    regularPrice: money(num(r.regularPrice), cur),
    discountPct: Number(r.discountPct),
    historicalLow: money(num(r.historicalLow), cur),
    isAtHistoricalLow: (r.isAtHistoricalLow as boolean | null) ?? null,
    reviewPositiveRatio: num(r.reviewPositiveRatio),
  };
}

/** Gom các dòng (genre × ngày) thành chuỗi điểm theo thể loại. */
export function groupTrends(rows: Row[]) {
  const byGenre = new Map<number, { genreId: number; genreName: string; points: ReturnType<typeof trendPoint>[] }>();
  for (const r of rows) {
    const id = Number(r.genreId);
    let g = byGenre.get(id);
    if (!g) {
      g = { genreId: id, genreName: String(r.genreName), points: [] };
      byGenre.set(id, g);
    }
    g.points.push(trendPoint(r));
  }
  return [...byGenre.values()];
}

function trendPoint(r: Row) {
  const growth = num(r.growth7d);
  return {
    date: isoDate(r.date) ?? "",
    gamesCount: Number(r.gamesCount),
    playerVolume: num(r.playerVolume),
    playerReach: num(r.playerReach),
    medianGamePlayers: num(r.medianGamePlayers),
    growth7d: growth,
    insufficientData: growth === null,
  };
}

export function mapGenrePriceStats(r: Row) {
  return {
    taxonomy: String(r.taxonomy),
    genreName: String(r.genreName),
    gamesCount: Number(r.gamesCount),
    paidGamesCount: Number(r.paidGamesCount),
    priceMin: money(num(r.priceMin), USD),
    priceP25: money(num(r.priceP25), USD),
    priceMedian: money(num(r.priceMedian), USD),
    priceP75: money(num(r.priceP75), USD),
    priceMax: money(num(r.priceMax), USD),
    onSaleCount: Number(r.onSaleCount),
    avgDiscountOnSale: num(r.avgDiscountOnSale),
    medianPositiveRatio: num(r.medianPositiveRatio),
  };
}

export function splitBuckets(rows: Row[]) {
  const out = { price: [] as Bucket[], discount: [] as Bucket[] };
  for (const r of rows) {
    const b = { label: String(r.bucketLabel), min: Number(r.bucketMin), max: num(r.bucketMax), gamesCount: Number(r.gamesCount) };
    if (r.bucketType === "price") out.price.push(b);
    else if (r.bucketType === "discount") out.discount.push(b);
  }
  return out;
}
type Bucket = { label: string; min: number; max: number | null; gamesCount: number };

export function mapSource(r: Row) {
  return {
    source: String(r.source),
    status: r.status as "ok" | "stale" | "failing",
    lastSuccessAt: isoTime(r.lastSuccessAt),
    freshnessThresholdHours: Number(r.freshnessThresholdHours),
    recordsLastRun: num(r.recordsLastRun),
    matchRate: num(r.matchRate),
    dqTestsPassed: num(r.dqTestsPassed),
    dqTestsFailed: num(r.dqTestsFailed),
  };
}

export function mapRun(r: Row) {
  return {
    runId: String(r.runId),
    flowName: String(r.flowName),
    source: (r.source as string | null) ?? null,
    status: String(r.status),
    startedAt: isoTime(r.startedAt),
    finishedAt: isoTime(r.finishedAt),
    recordsFetched: num(r.recordsFetched),
    recordsLoaded: num(r.recordsLoaded),
    errorCount: Number(r.errorCount ?? 0),
  };
}

export function ratio(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 10_000) / 10_000 : null;
}

/** Khoảng ngày cho /genres/trends: mặc định 30 ngày tới ngày mới nhất; tối đa maxDays. */
export function resolveRange(
  from: string | undefined,
  to: string | undefined,
  latest: string | null,
  defaultDays: number,
  maxDays: number,
): { from: string; to: string } | null {
  const end = to ?? latest;
  if (!end) return null;
  const endMs = Date.parse(`${end}T00:00:00Z`);
  const start = from ?? new Date(endMs - (defaultDays - 1) * 86_400_000).toISOString().slice(0, 10);
  const days = (endMs - Date.parse(`${start}T00:00:00Z`)) / 86_400_000 + 1;
  if (days > maxDays) {
    throw new RangeError(`date range must be at most ${maxDays} days`);
  }
  return { from: start, to: end };
}
