BEGIN;

INSERT INTO core.dim_game
  (steam_appid, name, slug, release_date,
   is_free, tracking_group, tracked_since)
VALUES
  (900001, 'Test RPG Alpha', 'test-rpg-alpha',
   '2024-01-10', false, 'top_reviews', CURRENT_DATE),
  (900002, 'Test Arena Free', 'test-arena-free',
   '2025-02-15', true, 'new_release', CURRENT_DATE),
  (900003, 'Test Strategy', 'test-strategy',
   '2023-05-20', false, 'top_reviews', CURRENT_DATE),
  (900004, 'Test Racing', 'test-racing',
   '2025-08-12', false, 'new_release', CURRENT_DATE),
  (900005, 'Test RPG Beta', 'test-rpg-beta',
   '2024-11-01', false, 'top_reviews', CURRENT_DATE),
  (900006, 'Test Puzzle Free', 'test-puzzle-free',
   '2025-01-25', true, 'new_release', CURRENT_DATE),
  (900007, 'Test Shooter', 'test-shooter',
   '2023-09-18', false, 'top_reviews', CURRENT_DATE),
  (900008, 'Test Unknown Price', 'test-unknown-price',
   '2026-01-01', false, 'new_release', CURRENT_DATE)
ON CONFLICT (steam_appid) DO NOTHING;

INSERT INTO marts.game_summary
  (game_id, steam_appid, name, slug, release_date,
   is_free, tracking_group, genres_steam,
   currency, current_price, discount_pct,
   current_players, review_wilson_score, data_as_of)
SELECT
  g.game_id, g.steam_appid, g.name, g.slug,
  g.release_date, g.is_free, g.tracking_group,
  CASE
    WHEN g.steam_appid IN (900001,900005)
      THEN ARRAY['RPG']
    WHEN g.steam_appid = 900003
      THEN ARRAY['Strategy']
    WHEN g.steam_appid = 900004
      THEN ARRAY['Racing']
    WHEN g.steam_appid = 900006
      THEN ARRAY['Puzzle']
    ELSE ARRAY['Action']
  END,
  'USD',
  CASE g.steam_appid
    WHEN 900001 THEN 59.99
    WHEN 900002 THEN 0
    WHEN 900003 THEN 29.99
    WHEN 900004 THEN 39.99
    WHEN 900005 THEN 19.99
    WHEN 900006 THEN 0
    WHEN 900007 THEN 49.99
    ELSE NULL
  END,
  CASE g.steam_appid
    WHEN 900001 THEN 20
    WHEN 900003 THEN 50
    WHEN 900005 THEN 75
    ELSE 0
  END,
  CASE g.steam_appid
    WHEN 900001 THEN 10000
    WHEN 900002 THEN 50000
    WHEN 900003 THEN 2500
    WHEN 900005 THEN 8000
    WHEN 900007 THEN 30000
    ELSE NULL
  END,
  CASE g.steam_appid
    WHEN 900001 THEN 0.95
    WHEN 900002 THEN 0.85
    WHEN 900003 THEN 0.90
    WHEN 900005 THEN 0.70
    ELSE NULL
  END,
  NOW()
FROM core.dim_game g
WHERE g.steam_appid BETWEEN 900001 AND 900008
ON CONFLICT (game_id) DO NOTHING;

COMMIT;
