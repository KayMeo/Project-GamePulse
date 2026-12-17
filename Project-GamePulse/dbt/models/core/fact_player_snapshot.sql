{{ config(tags=['hourly']) }}
-- 1 game × 1 giờ. Thiếu giờ nào thì không có dòng (không ghi 0, không nội suy).
select
    p.steam_appid::bigint         as game_id,
    p.observed_at::timestamptz    as observed_at,
    p.player_count::integer       as player_count,
    'steam'::text                 as _source,
    now()::timestamptz            as _loaded_at,
    p.run_id::uuid                as _run_id
from {{ ref('stg_steam__players') }} p
join {{ ref('dim_game') }} g on g.game_id = p.steam_appid
