with latest as (
    select distinct on (steam_appid) steam_appid, platforms
    from {{ ref('stg_steam__appdetails') }}
    where success and platforms is not null
    order by steam_appid, snapshot_date desc
)
select
    l.steam_appid::bigint     as game_id,
    p.platform_id::bigint     as platform_id,
    'steam'::text             as _source
from latest l
join {{ ref('dim_platform') }} p on (l.platforms ->> p.code)::boolean
join {{ ref('dim_game') }} g on g.game_id = l.steam_appid
