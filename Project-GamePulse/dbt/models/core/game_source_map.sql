select
    m.steam_appid::bigint            as game_id,
    m.source::text                   as source,
    m.source_game_id::text           as source_game_id,
    m.match_method::text             as match_method,
    m.confidence::numeric(3, 2)      as confidence,
    coalesce(m.matched_at, now())::timestamptz as matched_at
from {{ ref('int_game_source_matching') }} m
join {{ ref('dim_game') }} g on g.game_id = m.steam_appid
