import { pool } from "../db/client.js";

export interface GameFilters {
  search?: string;
  genre?: string;
  free?: boolean;
  sort: string;
  page: number;
  limit: number;
}

const sortColumns: Record<string, string> = {
  name: "name ASC",
  players: "current_players DESC NULLS LAST",
  rating: "review_wilson_score DESC NULLS LAST",
  discount: "discount_pct DESC NULLS LAST",
  price_asc: "current_price ASC NULLS LAST",
  price_desc: "current_price DESC NULLS LAST",
  newest: "release_date DESC NULLS LAST",
};

export async function findGames(filters: GameFilters) {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.search) {
    params.push(`%${filters.search}%`);
    conditions.push(`name ILIKE $${params.length}`);
  }

  if (filters.genre) {
    params.push(filters.genre);
    conditions.push(
      `$${params.length} = ANY(genres_steam)`
    );
  }

  if (filters.free !== undefined) {
    params.push(filters.free);
    conditions.push(`is_free = $${params.length}`);
  }

  const where = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const order = sortColumns[filters.sort] ?? sortColumns.name;

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM marts.game_summary ${where}`,
    params
  );

  const offset = (filters.page - 1) * filters.limit;

  const dataResult = await pool.query(
    `SELECT
       game_id, steam_appid, name, slug,
       header_image_url, release_date,
       is_free, genres_steam,
       currency, current_price, discount_pct,
       current_players, review_positive_ratio,
       data_as_of
     FROM marts.game_summary
     ${where}
     ORDER BY ${order}, game_id ASC
     LIMIT $${params.length + 1}
     OFFSET $${params.length + 2}`,
    [...params, filters.limit, offset]
  );

  return {
    data: dataResult.rows,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total: countResult.rows[0].total as number,
    },
  };
}

export async function findGameById(gameId: string) {
  const result = await pool.query(
    `SELECT *
     FROM marts.game_summary
     WHERE game_id = $1`,
    [gameId]
  );

  return result.rows[0] ?? null;
}

export async function findPriceHistory(gameId: number) {
  const result = await pool.query(
    `SELECT store_id, country_code, currency,
            price, regular_price, discount_pct,
            valid_from, valid_to, is_current
     FROM core.fact_price_history
     WHERE game_id = $1
     ORDER BY valid_from ASC, store_id ASC
     LIMIT 1000`,
    [gameId]
  );

  return result.rows;
}

export async function findPlayerHistory(gameId: number) {
  const result = await pool.query(
    `SELECT observed_at, player_count
     FROM core.fact_player_snapshot
     WHERE game_id = $1
     ORDER BY observed_at ASC
     LIMIT 1000`,
    [gameId]
  );

  return result.rows;
}

export async function findReviewHistory(gameId: number) {
  const result = await pool.query(
    `SELECT snapshot_date, total_positive,
            total_negative, total_reviews,
            review_score, review_score_desc
     FROM core.fact_review_snapshot
     WHERE game_id = $1
     ORDER BY snapshot_date ASC
     LIMIT 1000`,
    [gameId]
  );

  return result.rows;
}

export async function findGamesByIds(gameIds: number[]) {
  const result = await pool.query(
    `SELECT *
     FROM marts.game_summary
     WHERE game_id = ANY($1::bigint[])`,
    [gameIds]
  );

  return result.rows;
}
