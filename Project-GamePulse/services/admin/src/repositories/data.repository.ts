import { sql } from 'kysely';
import type { Database } from '../db/client.js';

export interface Counts {
  totalGames: number;
  activeGames: number;
  playerSnapshots: number;
  priceRecords: number;
  reviewSnapshots: number;
  missingPrice: number;
  missingReviews: number;
  missingPlayers: number;
  missingGenres: number;
  notInMarts: number;
}

export const dataRepository = (db: Database) => ({
  ping: () => sql`SELECT 1`.execute(db),

  /**
   * "Thiếu dữ liệu" tính trên game đang active; game miễn phí không cần giá.
   * missingPlayers = không có snapshot nào trong 24 giờ qua.
   */
  async counts(): Promise<Counts> {
    const { rows } = await sql<Counts>`
      WITH active AS (SELECT game_id, is_free FROM core.dim_game WHERE is_active)
      SELECT
        (SELECT count(*) FROM core.dim_game)             AS total_games,
        (SELECT count(*) FROM active)                    AS active_games,
        (SELECT count(*) FROM core.fact_player_snapshot) AS player_snapshots,
        (SELECT count(*) FROM core.fact_price_history)   AS price_records,
        (SELECT count(*) FROM core.fact_review_snapshot) AS review_snapshots,
        (SELECT count(*) FROM active a WHERE NOT a.is_free AND NOT EXISTS (
           SELECT 1 FROM core.fact_price_history p WHERE p.game_id = a.game_id AND p.is_current
        )) AS missing_price,
        (SELECT count(*) FROM active a WHERE NOT EXISTS (
           SELECT 1 FROM core.fact_review_snapshot r WHERE r.game_id = a.game_id
        )) AS missing_reviews,
        (SELECT count(*) FROM active a WHERE NOT EXISTS (
           SELECT 1 FROM core.fact_player_snapshot s
           WHERE s.game_id = a.game_id AND s.observed_at > now() - interval '24 hours'
        )) AS missing_players,
        (SELECT count(*) FROM active a WHERE NOT EXISTS (
           SELECT 1 FROM core.bridge_game_genre g WHERE g.game_id = a.game_id
        )) AS missing_genres,
        (SELECT count(*) FROM active a WHERE NOT EXISTS (
           SELECT 1 FROM marts.game_summary m WHERE m.game_id = a.game_id
        )) AS not_in_marts
    `.execute(db);
    // CamelCasePlugin đổi tên cột của raw query sang camelCase.
    return rows[0] as Counts;
  },

  async martsDataAsOf(): Promise<Date | null> {
    const row = await db
      .selectFrom('marts.gameSummary')
      .select((eb) => eb.fn.max('dataAsOf').as('dataAsOf'))
      .executeTakeFirst();
    return row?.dataAsOf ?? null;
  },

  async lastSuccessfulRunAt(): Promise<Date | null> {
    const row = await db
      .selectFrom('ops.pipelineRun')
      .select((eb) => eb.fn.max('finishedAt').as('finishedAt'))
      .where('status', 'in', ['success', 'success_with_errors'])
      .executeTakeFirst();
    return row?.finishedAt ?? null;
  },

  sources: () =>
    db
      .selectFrom('marts.sourceStatus')
      .select(['source', 'status', 'lastSuccessAt', 'recordsLastRun', 'dqTestsFailed'])
      .orderBy('source')
      .execute(),
});

export type DataRepository = ReturnType<typeof dataRepository>;
