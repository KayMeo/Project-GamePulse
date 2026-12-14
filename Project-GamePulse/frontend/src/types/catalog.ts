export interface GameSummary {
  game_id: string;
  steam_appid: number;
  name: string;
  slug: string;
  header_image_url: string | null;
  release_date: string | null;
  is_free: boolean;
  genres_steam: string[];
  currency: string | null;
  current_price: string | null;
  discount_pct: number | null;
  current_players: number | null;
  review_positive_ratio: number | string | null;
  data_as_of: string | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
}

export interface DiscoveryResponse {
  data: GameSummary[];
  pagination: Pagination;
}

export type GameSort =
  | "name"
  | "players"
  | "rating"
  | "discount"
  | "price_asc"
  | "price_desc"
  | "newest";

export interface DiscoveryQuery {
  search?: string;
  genre?: string;
  free?: boolean;
  sort?: GameSort;
  page?: number;
  limit?: number;
}

export type NumericValue = number | string;

export interface GameDetail extends GameSummary {
  tracking_group: string | null;

  genres_igdb: string[];
  developers: string[];
  publishers: string[];

  supports_windows: boolean | null;
  supports_mac: boolean | null;
  supports_linux: boolean | null;
  consoles: string[];

  regular_price: NumericValue | null;
  historical_low: NumericValue | null;
  is_at_historical_low: boolean | null;
  best_store: string | null;
  best_store_price: NumericValue | null;

  avg_players_24h: NumericValue | null;
  peak_players_24h: NumericValue | null;
  avg_players_7d: NumericValue | null;
  player_growth_7d: NumericValue | null;

  review_total: NumericValue | null;
  review_positive: NumericValue | null;
  review_negative: NumericValue | null;
  review_wilson_score: NumericValue | null;
  review_score_desc: string | null;
  review_velocity_7d: NumericValue | null;

  critic_score: NumericValue | null;
  critic_score_source: string | null;

  owners_min: NumericValue | null;
  owners_max: NumericValue | null;
}

export interface GameDetailResponse {
  data: GameDetail;
}

export interface PriceHistoryEntry {
  store_id: string;
  country_code: string;
  currency: string;
  price: NumericValue;
  regular_price: NumericValue | null;
  discount_pct: number | null;
  valid_from: string;
  valid_to: string | null;
  is_current: boolean;
}

export interface PlayerHistoryEntry {
  observed_at: string;
  player_count: number;
}

export interface ReviewHistoryEntry {
  snapshot_date: string;
  total_positive: number;
  total_negative: number;
  total_reviews: number;
  review_score: NumericValue | null;
  review_score_desc: string | null;
}

export type HistoryType =
  | "prices"
  | "players"
  | "reviews";

export interface HistoryResponse<
  T,
  K extends HistoryType
> {
  game_id: number;
  type: K;
  data: T[];
}

export type PriceHistoryResponse = HistoryResponse<
  PriceHistoryEntry,
  "prices"
>;

export type PlayerHistoryResponse = HistoryResponse<
  PlayerHistoryEntry,
  "players"
>;

export type ReviewHistoryResponse = HistoryResponse<
  ReviewHistoryEntry,
  "reviews"
>;

export interface CompareResponse {
  count: number;
  games: GameDetail[];
}