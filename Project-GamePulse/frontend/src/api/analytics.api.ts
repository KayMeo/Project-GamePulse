import { apiGet } from "./client";

import type {
  OverviewResponse,
  GenreTrendsResponse,
  PriceDistributionResponse,
  TopDiscountsResponse,
  PlatformsResponse,
  SourcesStatusResponse,
} from "../types/analytics";

const BASE_URL =
  import.meta.env.VITE_ANALYTICS_API_URL || "/api/analytics";

export function getOverview(signal?: AbortSignal) {
  return apiGet<OverviewResponse>(
    `${BASE_URL}/overview`,
    signal
  );
}

export function getGenreTrends(signal?: AbortSignal) {
  return apiGet<GenreTrendsResponse>(
    `${BASE_URL}/genres/trends`,
    signal
  );
}

export function getPriceDistribution(signal?: AbortSignal) {
  return apiGet<PriceDistributionResponse>(
    `${BASE_URL}/prices/distribution`,
    signal
  );
}

export function getTopDiscounts(signal?: AbortSignal) {
  return apiGet<TopDiscountsResponse>(
    `${BASE_URL}/discounts/top`,
    signal
  );
}

export function getPlatforms(signal?: AbortSignal) {
  return apiGet<PlatformsResponse>(
    `${BASE_URL}/platforms`,
    signal
  );
}

export function getSourcesStatus(signal?: AbortSignal) {
  return apiGet<SourcesStatusResponse>(
    `${BASE_URL}/sources/status`,
    signal
  );
}