-- IStoreBrowseService/GetItems: 1 app × 1 ngày (UTC). Gồm cả dữ liệu lúc chọn game (mọi app).
with items as (
    select
        (item ->> 'appid')::int                  as steam_appid,
        {{ utc_date('r.fetched_at') }}           as snapshot_date,
        item,
        r.fetched_at,
        r.run_id
    from {{ source('raw', 'api_response') }} r,
         jsonb_array_elements(r.payload -> 'response' -> 'store_items') item
    where r.source = 'steam_web_api' and r.endpoint = 'store_items' and r.http_status = 200
      and (item ->> 'success')::int = 1
),
dedup as (
    select distinct on (steam_appid, snapshot_date) *
    from items
    order by steam_appid, snapshot_date, fetched_at desc
)
select
    steam_appid,
    snapshot_date,
    item ->> 'name'                                                    as name,
    (item ->> 'type')::int                                             as item_type,
    (item ->> 'visible')::boolean                                      as visible,
    to_timestamp((item -> 'release' ->> 'steam_release_date')::bigint) as steam_release_at,
    (item -> 'reviews' -> 'summary_filtered' ->> 'review_count')::int  as review_count,
    (item -> 'reviews' -> 'summary_filtered' ->> 'percent_positive')::int as percent_positive,
    (item -> 'reviews' -> 'summary_filtered' ->> 'review_score')::smallint as review_score,
    item -> 'reviews' -> 'summary_filtered' ->> 'review_score_label'   as review_score_desc,
    fetched_at,
    run_id
from dedup
