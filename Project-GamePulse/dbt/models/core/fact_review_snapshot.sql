-- D-040: tổng + review_score từ GetItems (khớp trang store);
-- positive/negative từ GetAppReviews (languages[0]=all). Thiếu GetAppReviews → ước tính từ %.
with items as (
    select * from {{ ref('stg_steam__store_items') }} where review_count is not null
),
reviews as (
    select * from {{ ref('stg_steam__app_reviews') }}
),
joined as (
    select
        coalesce(i.steam_appid, r.steam_appid)        as steam_appid,
        coalesce(i.snapshot_date, r.snapshot_date)    as snapshot_date,
        coalesce(i.review_count, r.total_reviews)     as total_reviews,
        coalesce(r.total_positive,
                 round(i.review_count * i.percent_positive / 100.0)::int) as total_positive,
        coalesce(r.total_negative,
                 i.review_count - round(i.review_count * i.percent_positive / 100.0)::int)
                                                      as total_negative,
        coalesce(i.review_score, r.review_score)      as review_score,
        coalesce(i.review_score_desc, r.review_score_desc) as review_score_desc,
        case when r.steam_appid is null then 'steam_store_items_est'
             when i.steam_appid is null then 'steam_app_reviews'
             else 'steam' end                          as _source,
        coalesce(r.run_id, i.run_id)                   as run_id
    from items i
    full join reviews r using (steam_appid, snapshot_date)
)
select
    j.steam_appid::bigint          as game_id,
    j.snapshot_date::date          as snapshot_date,
    j.total_positive::integer      as total_positive,
    j.total_negative::integer      as total_negative,
    j.total_reviews::integer       as total_reviews,
    j.review_score::smallint       as review_score,
    j.review_score_desc::text      as review_score_desc,
    j._source::text                as _source,
    now()::timestamptz             as _loaded_at,
    j.run_id::uuid                 as _run_id
from joined j
join {{ ref('dim_game') }} g on g.game_id = j.steam_appid
where j.total_reviews is not null and j.total_positive is not null and j.total_negative is not null
