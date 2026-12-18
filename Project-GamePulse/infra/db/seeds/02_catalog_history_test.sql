BEGIN;

-- PLAYER HISTORY: 3 snapshots cho mỗi game mẫu
INSERT INTO core.fact_player_snapshot
  (game_id, observed_at, player_count)
SELECT
  g.game_id,
  s.observed_at,
  CASE g.steam_appid
    WHEN 900001 THEN s.base_count
    WHEN 900002 THEN s.base_count * 5
    WHEN 900007 THEN s.base_count * 3
  END
FROM core.dim_game g
CROSS JOIN (
  VALUES
    ('2026-11-20 12:00:00+00'::timestamptz, 8000),
    ('2026-11-21 12:00:00+00'::timestamptz, 9000),
    ('2026-11-22 12:00:00+00'::timestamptz, 10000)
) AS s(observed_at, base_count)
WHERE g.steam_appid IN (900001, 900002, 900007)
ON CONFLICT (game_id, observed_at) DO NOTHING;

-- REVIEW HISTORY: 3 ngày dữ liệu cho 2 game
INSERT INTO core.fact_review_snapshot
  (game_id, snapshot_date, total_positive,
   total_negative, total_reviews,
   review_score, review_score_desc)
SELECT
  g.game_id,
  s.snapshot_date,
  s.positive,
  s.negative,
  s.positive + s.negative,
  NULL,
  'Very Positive'
FROM core.dim_game g
CROSS JOIN (
  VALUES
    ('2026-11-20'::date, 800, 100),
    ('2026-11-21'::date, 850, 105),
    ('2026-11-22'::date, 900, 110)
) AS s(snapshot_date, positive, negative)
WHERE g.steam_appid IN (900001, 900005)
ON CONFLICT (game_id, snapshot_date) DO NOTHING;

COMMIT;
