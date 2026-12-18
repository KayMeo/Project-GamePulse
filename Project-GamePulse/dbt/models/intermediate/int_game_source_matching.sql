-- Ghép game với nguồn khác. Thứ tự ưu tiên: seed thủ công (1.0) → ITAD lookup theo appid (1.0).
-- IGDB external_games và fuzzy theo tên: Phiên 4 (chưa có key IGDB).
with manual as (
    select steam_appid, source, source_game_id, 'manual' as match_method,
           1.00::numeric(3, 2) as confidence, null::timestamptz as matched_at, 1 as priority
    from {{ ref('manual_game_mapping') }}
),
itad_lookup as (
    select steam_appid, 'itad' as source, itad_id as source_game_id, 'lookup' as match_method,
           1.00::numeric(3, 2) as confidence, first_matched_at as matched_at, 2 as priority
    from {{ ref('stg_itad__lookup') }}
    where itad_id is not null
),
candidates as (
    select * from manual
    union all
    select * from itad_lookup
),
best as (
    select distinct on (c.steam_appid, c.source) c.*
    from candidates c
    join {{ ref('int_tracked_games') }} t using (steam_appid)
    order by c.steam_appid, c.source, c.priority
)
select * from best
