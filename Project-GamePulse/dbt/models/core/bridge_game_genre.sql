-- Thể loại theo appdetails mới nhất; một game thuộc mọi thể loại của nó (D-039).
with latest as (
    select distinct on (steam_appid) steam_appid, genres
    from {{ ref('stg_steam__appdetails') }}
    where success
    order by steam_appid, snapshot_date desc
)
select distinct
    l.steam_appid::bigint     as game_id,
    (g ->> 'id')::bigint      as genre_id
from latest l
join {{ ref('dim_game') }} d on d.game_id = l.steam_appid,
     jsonb_array_elements(l.genres) g
where jsonb_typeof(l.genres) = 'array'
