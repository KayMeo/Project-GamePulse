export type NullableNumber = number | null;

export type Money = {
  amount: number;
  currency: string;
} | null;

export interface Attribution {
  text: string;
  url: string;
}

export interface AnalyticsMeta {
  dataAsOf: string | null;
  attribution?: Attribution;
}

export interface AnalyticsResponse<T, M = AnalyticsMeta> {
  data: T;
  meta: M;
}

// Overview

export interface OverviewKpis {
  trackedGames: number;
  totalCurrentPlayers: NullableNumber;
  onSaleRatio: NullableNumber;
  gamesAtHistoricalLow: number;
}

export interface TopPlayerGame {
  gameId: number;
  name: string;
  slug: string;
  headerImageUrl: string | null;
  currentPlayers: NullableNumber;
  playerGrowth7d: NullableNumber;
  insufficientData: boolean;
}

export interface RisingGenre {
  genreId: number;
  name: string;
  playerVolume: NullableNumber;
  growth7d: NullableNumber;
  insufficientData: boolean;
}

export interface BestDeal {
  gameId: number;
  name: string;
  price: Money;
  regularPrice: Money;
  discountPct: number;
  isAtHistoricalLow: boolean | null;
}

export interface OverviewData {
  kpis: OverviewKpis;
  topPlayers: TopPlayerGame[];
  risingGenres: RisingGenre[];
  risingGenresInsufficientData: boolean;
  bestDeals: BestDeal[];
}

export type OverviewResponse =
  AnalyticsResponse<OverviewData>;

// Genre trends

export interface GenreTrendPoint {
  date: string;
  gamesCount: number;
  playerVolume: NullableNumber;
  playerReach: NullableNumber;
  medianGamePlayers: NullableNumber;
  growth7d: NullableNumber;
  insufficientData: boolean;
}

export interface GenreTrend {
  genreId: number;
  genreName: string;
  points: GenreTrendPoint[];
}

export interface GenreTrendsMeta extends AnalyticsMeta {
  taxonomy: string;
  from: string | null;
  to: string | null;
}

export type GenreTrendsResponse =
  AnalyticsResponse<GenreTrend[], GenreTrendsMeta>;

// Price distribution

export interface GenrePriceStats {
  taxonomy: string;
  genreName: string;
  gamesCount: number;
  paidGamesCount: number;
  priceMin: Money;
  priceP25: Money;
  priceMedian: Money;
  priceP75: Money;
  priceMax: Money;
  onSaleCount: number;
  avgDiscountOnSale: NullableNumber;
  medianPositiveRatio: NullableNumber;
}

export interface DistributionBucket {
  label: string;
  min: number;
  max: NullableNumber;
  gamesCount: number;
}

export interface PriceDistributionData {
  genres: GenrePriceStats[];
  buckets: {
    price: DistributionBucket[];
    discount: DistributionBucket[];
  };
}

export interface PriceDistributionMeta extends AnalyticsMeta {
  note: string;
}

export type PriceDistributionResponse =
  AnalyticsResponse<
    PriceDistributionData,
    PriceDistributionMeta
  >;

// Top discounts

export interface TopDiscount {
  rank: number;
  gameId: number;
  name: string;
  storeName: string;
  price: Money;
  regularPrice: Money;
  discountPct: number;
  historicalLow: Money;
  isAtHistoricalLow: boolean | null;
  reviewPositiveRatio: NullableNumber;
}

export type TopDiscountsResponse =
  AnalyticsResponse<TopDiscount[]>;

// Platforms

export interface PlatformStat {
  code: string;
  name: string;
  type: string;
  gamesCount: number;
  sharePct: number;
}

export interface StorePriceGap {
  storeName: string;
  gamesListed: number;
  gamesCheaperThanSteam: number;
  pctCheaper: number;
  avgGapPct: NullableNumber;
}

export interface PlatformsData {
  platforms: PlatformStat[];
  storePriceGap: StorePriceGap[];
}

export type PlatformsResponse =
  AnalyticsResponse<PlatformsData>;

// Data sources

export type SourceStatus =
  "ok" | "stale" | "failing";

export interface DataSourceStatus {
  source: string;
  status: SourceStatus;
  lastSuccessAt: string | null;
  freshnessThresholdHours: number;
  recordsLastRun: NullableNumber;
  matchRate: NullableNumber;
  dqTestsPassed: NullableNumber;
  dqTestsFailed: NullableNumber;
}

export interface MetricDefinition {
  metricCode: string;
  name: string;
  label: "provided" | "derived" | "estimated";
  source: string | null;
  formula: string | null;
  minData: string | null;
}

export interface PipelineRun {
  runId: string;
  flowName: string;
  source: string | null;
  status: string;
  startedAt: string | null;
  finishedAt: string | null;
  recordsFetched: NullableNumber;
  recordsLoaded: NullableNumber;
  errorCount: number;
}

export interface SourcesStatusData {
  sources: DataSourceStatus[];
  metrics: MetricDefinition[];
  recentRuns: PipelineRun[];
}

export type SourcesStatusResponse =
  AnalyticsResponse<SourcesStatusData>;