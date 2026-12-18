BEGIN;

-- Tạo Steam Store nếu chưa tồn tại
INSERT INTO core.dim_store (name)
VALUES ('Steam')
ON CONFLICT (name) DO NOTHING;

-- Tạo lịch sử giá cho 3 game
WITH price_data AS (
  SELECT *
  FROM (VALUES
    (900001, '2026-11-20 12:00:00+00'::timestamptz,
     '2026-11-21 12:00:00+00'::timestamptz,
     59.99::numeric, 59.99::numeric, 0),

    (900001, '2026-11-21 12:00:00+00'::timestamptz,
     NULL::timestamptz,
     47.99::numeric, 59.99::numeric, 20),

    (900005, '2026-11-20 12:00:00+00'::timestamptz,
     NULL::timestamptz,
     19.99::numeric, 79.99::numeric, 75),

    (900002, '2026-11-20 12:00:00+00'::timestamptz,
     NULL::timestamptz,
     0::numeric, 0::numeric, 0)
  ) AS v(
    steam_appid, valid_from, valid_to,
    price, regular_price, discount_pct
  )
)
INSERT INTO core.fact_price_history (
  game_id, store_id, country_code, currency,
  price, regular_price, discount_pct,
  valid_from, valid_to, is_current, _source
)
SELECT
  g.game_id,
  s.store_id,
  'US',
  'USD',
  p.price,
  p.regular_price,
  p.discount_pct,
  p.valid_from,
  p.valid_to,
  p.valid_to IS NULL,
  'test_seed'
FROM price_data p
JOIN core.dim_game g
  ON g.steam_appid = p.steam_appid
CROSS JOIN (
  SELECT store_id
  FROM core.dim_store
  WHERE name = 'Steam'
) s
WHERE NOT EXISTS (
  SELECT 1
  FROM core.fact_price_history existing
  WHERE existing.game_id = g.game_id
    AND existing.store_id = s.store_id
    AND existing.country_code = 'US'
    AND existing.valid_from = p.valid_from
);

COMMIT;
