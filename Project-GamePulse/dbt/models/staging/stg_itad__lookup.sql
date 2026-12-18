-- Steam appid → ITAD game id theo lần lookup mới nhất (itad_id null = ITAD không có).
with kv as (
    select
        substr(e.key, 5)::int    as steam_appid,
        e.value #>> '{}'         as itad_id,
        r.fetched_at
    from {{ source('raw', 'api_response') }} r,
         jsonb_each(r.payload) e
    where r.source = 'itad' and r.endpoint = 'lookup' and r.http_status = 200
      and e.key like 'app/%'
),
first_match as (
    select steam_appid, itad_id, min(fetched_at) as first_matched_at
    from kv where itad_id is not null
    group by steam_appid, itad_id
)
select distinct on (kv.steam_appid)
    kv.steam_appid,
    kv.itad_id,
    kv.fetched_at                as looked_up_at,
    fm.first_matched_at
from kv
left join first_match fm using (steam_appid, itad_id)
order by kv.steam_appid, kv.fetched_at desc
