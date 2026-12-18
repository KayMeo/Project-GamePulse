-- GetAppReviews (languages[0]=all): positive/negative chính xác. 1 game × 1 ngày (UTC).
-- Chỉ nhận purchase_type dạng số (0 = mua trên Steam, 1 = tất cả, theo counts_all_purchases).
-- Bản ghi purchase_type = 'all' (chuỗi, bị Steam coi là 0 → sai với game F2P) bị loại.
with src as (
    select
        request_key::int                       as steam_appid,
        {{ utc_date('fetched_at') }}           as snapshot_date,
        payload -> 'response' -> 'query_summary' as qs,
        params,
        fetched_at,
        run_id
    from {{ source('raw', 'api_response') }}
    where source = 'steam_reviews' and endpoint = 'app_reviews' and http_status = 200
      and params ->> 'languages[0]' = 'all'
      and params ->> 'purchase_type' in ('0', '1')
),
dedup as (
    select distinct on (steam_appid, snapshot_date) *
    from src
    order by steam_appid, snapshot_date, fetched_at desc
)
select
    steam_appid,
    snapshot_date,
    (qs ->> 'total_positive')::int        as total_positive,
    (qs ->> 'total_negative')::int        as total_negative,
    (qs ->> 'total_reviews')::int         as total_reviews,
    (qs ->> 'review_score')::smallint     as review_score,
    qs ->> 'review_score_desc'            as review_score_desc,
    fetched_at,
    run_id
from dedup
where qs is not null
