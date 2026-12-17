select
    a.steam_appid::bigint             as game_id,
    'steam_metacritic'::text          as score_source,
    a.metacritic_score::numeric(5, 2) as score,
    null::integer                     as score_count,
    a.snapshot_date::date             as snapshot_date,
    now()::timestamptz                as _loaded_at,
    a.run_id::uuid                    as _run_id
from {{ ref('stg_steam__appdetails') }} a
join {{ ref('dim_game') }} g on g.game_id = a.steam_appid
where a.success and a.metacritic_score is not null
