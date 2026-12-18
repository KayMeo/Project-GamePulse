// Dữ liệu GIẢ cho test và demo trong bộ nhớ. Mật khẩu ở đây không dùng cho bất kỳ môi trường thật nào.
import type { PGlite } from '@electric-sql/pglite';
import { hashPassword } from '../../src/security.js';

export const TEST_PASSWORD = 'local-demo-password';
export const FAILED_RUN_ID = '00000000-0000-4000-8000-000000000002';
export const OK_RUN_ID = '00000000-0000-4000-8000-000000000001';

export async function seed(db: PGlite) {
  const hash = await hashPassword(TEST_PASSWORD);
  for (const role of ['viewer', 'operator', 'admin']) {
    await db.query(
      'INSERT INTO admin.user_account (username, password_hash, role) VALUES ($1, $2, $3)',
      [role, hash, role],
    );
  }
  await db.exec(`
    INSERT INTO core.dim_game (steam_appid, name, slug, is_free, tracking_group, tracked_since)
    VALUES (1001, 'Sample Quest', 'sample-quest', false, 'top_reviews', current_date - 20),
           (1002, 'Demo Arena', 'demo-arena', true, 'top_reviews', current_date - 20),
           (1003, 'Placeholder 100% Racer', 'placeholder-racer', false, 'new_release', current_date - 5);

    INSERT INTO core.dim_store (name) VALUES ('Steam');
    INSERT INTO core.fact_price_history
      (game_id, store_id, country_code, currency, price, regular_price, discount_pct,
       valid_from, is_current, _source)
    VALUES (1, 1, 'US', 'USD', 9.99, 19.99, 50, now() - interval '2 days', true, 'steam');
    INSERT INTO core.fact_player_snapshot (game_id, observed_at, player_count)
    VALUES (1, date_trunc('hour', now()) - interval '1 hour', 1200),
           (2, date_trunc('hour', now()) - interval '3 days', 300);
    INSERT INTO core.fact_review_snapshot
      (game_id, snapshot_date, total_positive, total_negative, total_reviews)
    VALUES (1, current_date, 90, 10, 100);

    INSERT INTO marts.game_summary
      (game_id, steam_appid, name, slug, is_free, tracking_group, data_as_of)
    VALUES (1, 1001, 'Sample Quest', 'sample-quest', false, 'top_reviews', now() - interval '2 hours');
    INSERT INTO marts.source_status
      (source, last_success_at, freshness_threshold, status, records_last_run, dq_tests_failed)
    VALUES ('steam', now() - interval '1 hour', interval '3 hours', 'ok', 3, 0),
           ('itad', now() - interval '3 days', interval '36 hours', 'stale', 0, 1);

    INSERT INTO ops.pipeline_run
      (run_id, flow_name, source, started_at, finished_at, status,
       records_fetched, records_loaded, error_count, error_sample)
    VALUES ('${OK_RUN_ID}', 'ingest_players_hourly', 'steam', now() - interval '1 hour',
            now() - interval '59 minutes', 'success', 3, 3, 0, NULL),
           ('${FAILED_RUN_ID}', 'daily_pipeline', 'itad', now() - interval '5 hours',
            now() - interval '4 hours', 'failed', 0, 0, 3, 'HTTP 503 from price source (sample)');

    INSERT INTO admin.tracked_game (steam_appid, name, tracking_group, tracked_since, updated_by)
    SELECT steam_appid, name, tracking_group, tracked_since, 'seed' FROM core.dim_game;
  `);
}
