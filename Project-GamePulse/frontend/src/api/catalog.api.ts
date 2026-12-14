import { apiGet } from "./client";

import type {
  DiscoveryQuery,
  DiscoveryResponse,
  GameDetailResponse,
  PriceHistoryResponse,
  PlayerHistoryResponse,
  ReviewHistoryResponse,
  CompareResponse,
} from "../types/catalog";
const BASE_URL =
  import.meta.env.VITE_CATALOG_API_URL || "/api/catalog";

export function getGames(
  query: DiscoveryQuery = {},
  signal?: AbortSignal
): Promise<DiscoveryResponse> {
  const params = new URLSearchParams();

  if (query.search?.trim()) {
    params.set("search", query.search.trim());
  }

  if (query.genre) {
    params.set("genre", query.genre);
  }

  if (query.free !== undefined) {
    params.set("free", String(query.free));
  }

  if (query.sort) {
    params.set("sort", query.sort);
  }

  params.set("page", String(query.page ?? 1));
  params.set("limit", String(query.limit ?? 20));

  return apiGet<DiscoveryResponse>(
    `${BASE_URL}/games?${params.toString()}`,
    signal
  );
}

export function getGameDetail(
  gameId: string,
  signal?: AbortSignal
): Promise<GameDetailResponse> {
  return apiGet<GameDetailResponse>(
    `${BASE_URL}/games/${encodeURIComponent(gameId)}`,
    signal
  );
}

export function getPriceHistory(
  gameId: string,
  signal?: AbortSignal
): Promise<PriceHistoryResponse> {
  return apiGet<PriceHistoryResponse>(
    `${BASE_URL}/games/${encodeURIComponent(gameId)}/prices`,
    signal
  );
}

export function getPlayerHistory(
  gameId: string,
  signal?: AbortSignal
): Promise<PlayerHistoryResponse> {
  return apiGet<PlayerHistoryResponse>(
    `${BASE_URL}/games/${encodeURIComponent(gameId)}/players`,
    signal
  );
}

export function getReviewHistory(
  gameId: string,
  signal?: AbortSignal
): Promise<ReviewHistoryResponse> {
  return apiGet<ReviewHistoryResponse>(
    `${BASE_URL}/games/${encodeURIComponent(gameId)}/reviews`,
    signal
  );
}

export function compareGames(
  ids: string[],
  signal?: AbortSignal
): Promise<CompareResponse> {
  const params = new URLSearchParams({
    ids: ids.join(","),
  });

  return apiGet<CompareResponse>(
    `${BASE_URL}/games/compare?${params.toString()}`,
    signal
  );
}