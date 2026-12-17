-- 1 game × 1 ngày (UTC), giữ lần lấy mới nhất trong ngày.
with src as (
    select
        request_key::int                         as steam_appid,
        {{ utc_date('fetched_at') }}             as snapshot_date,
        (payload -> request_key ->> 'success')::boolean as success,
        case when jsonb_typeof(payload -> request_key -> 'data') = 'object'
             then payload -> request_key -> 'data' end  as data,
        fetched_at,
        run_id
    from {{ source('raw', 'api_response') }}
    where source = 'steam_store' and endpoint = 'appdetails' and http_status = 200
),
dedup as (
    select distinct on (steam_appid, snapshot_date) *
    from src
    order by steam_appid, snapshot_date, fetched_at desc
)
select
    steam_appid,
    snapshot_date,
    success,
    data ->> 'type'                                        as app_type,
    data ->> 'name'                                        as name,
    (data ->> 'is_free')::boolean                          as is_free,
    nullif(data ->> 'short_description', '')               as short_description,
    nullif(data ->> 'header_image', '')                    as header_image_url,
    (data -> 'release_date' ->> 'coming_soon')::boolean    as coming_soon,
    {{ parse_steam_date("data -> 'release_date' ->> 'date'") }} as release_date,
    data -> 'price_overview' ->> 'currency'                as currency,
    (data -> 'price_overview' ->> 'final')::numeric / 100  as price,
    (data -> 'price_overview' ->> 'initial')::numeric / 100 as regular_price,
    (data -> 'price_overview' ->> 'discount_percent')::int as discount_pct,
    (data -> 'metacritic' ->> 'score')::numeric            as metacritic_score,
    data -> 'genres'                                       as genres,
    data -> 'platforms'                                    as platforms,
    data -> 'developers'                                   as developers,
    data -> 'publishers'                                   as publishers,
    fetched_at,
    run_id
from dedup
