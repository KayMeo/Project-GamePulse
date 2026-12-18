with latest as (
    select distinct on (steam_appid) steam_appid, developers, publishers
    from {{ ref('stg_steam__appdetails') }}
    where success
    order by steam_appid, snapshot_date desc
),
roles as (
    select steam_appid, trim(n #>> '{}') as name, 'developer' as role
    from latest, jsonb_array_elements(coalesce(developers, '[]')) n
    union
    select steam_appid, trim(n #>> '{}') as name, 'publisher' as role
    from latest, jsonb_array_elements(coalesce(publishers, '[]')) n
)
select distinct
    r.steam_appid::bigint     as game_id,
    c.company_id::bigint      as company_id,
    r.role::text              as role
from roles r
join {{ ref('dim_company') }} c on c.name = r.name
join {{ ref('dim_game') }} g on g.game_id = r.steam_appid
