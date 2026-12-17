{{ config(tags=['hourly'], post_hook=[
    "create index on {{ this }} using gin (name gin_trgm_ops)",
    "create index on {{ this }} using gin (genres_steam)",
    "create index on {{ this }} (current_price)",
    "create index on {{ this }} (current_players desc nulls last)",
    "create index on {{ this }} (review_wilson_score desc nulls last)",
    "create index on {{ this }} (discount_pct desc nulls last)",
]) }}
-- 1 dòng / game đang theo dõi. Chỉ số cần N ngày mà chưa đủ → NULL.
with games as (
    select * from {{ ref('dim_game') }} where is_active
),
genres as (
    select bg.game_id, array_agg(g.name order by g.name) as names
    from {{ ref('bridge_game_genre') }} bg
    join {{ ref('dim_genre') }} g using (genre_id)
    where g.taxonomy = 'steam'
    group by 1
),
companies as (
    select bc.game_id,
           array_agg(c.name order by c.name) filter (where bc.role = 'developer') as developers,
           array_agg(c.name order by c.name) filter (where bc.role = 'publisher') as publishers
    from {{ ref('bridge_game_company') }} bc
    join {{ ref('dim_company') }} c using (company_id)
    group by 1
),
platforms as (
    select bp.game_id,
           bool_or(p.code = 'windows') as win,
           bool_or(p.code = 'mac')     as mac,
           bool_or(p.code = 'linux')   as linux
    from {{ ref('bridge_game_platform') }} bp
    join {{ ref('dim_platform') }} p using (platform_id)
    group by 1
),
price_now as (
    select game_id, currency, price, regular_price, discount_pct
    from {{ ref('fact_price_history') }}
    where is_current and store_id = 61 and country_code = 'US'
),
price_low as (
    -- M-G02. Game trả phí: bỏ các khoảng regular_price = 0 – ITAD ghi 0/0 khi game không bán
    -- (gỡ khỏi store, chưa mở bán), không phải miễn phí. Đợt tặng 100% (regular > 0) vẫn tính.
    -- Chỉ loại khỏi phép tính; số liệu ITAD trong core.fact_price_history giữ nguyên.
    select h.game_id, min(h.price) as historical_low
    from {{ ref('fact_price_history') }} h
    join games g using (game_id)
    where h.store_id = 61 and h.country_code = 'US'
      and (g.is_free or h.regular_price > 0)
    group by 1
),
players as (
    select
        game_id,
        (array_agg(player_count order by observed_at desc)
            filter (where observed_at >= now() - interval '24 hours'))[1]          as current_players,
        avg(player_count) filter (where observed_at >= now() - interval '24 hours') as avg_24h,
        max(player_count) filter (where observed_at >= now() - interval '24 hours') as peak_24h,
        avg(player_count) filter (where observed_at >= now() - interval '7 days')   as avg_7d,
        avg(player_count) filter (where observed_at <  now() - interval '7 days'
                                    and observed_at >= now() - interval '14 days')   as avg_prev_7d,
        min(observed_at)                                                            as first_seen
    from {{ ref('fact_player_snapshot') }}
    group by 1
),
reviews_latest as (
    select distinct on (game_id) *
    from {{ ref('fact_review_snapshot') }}
    order by game_id, snapshot_date desc
),
reviews_week_ago as (   -- M-R05: cần bản ghi đúng 7 ngày trước bản mới nhất
    select r.game_id, r.total_reviews as total_7d_ago
    from {{ ref('fact_review_snapshot') }} r
    join reviews_latest l on l.game_id = r.game_id and r.snapshot_date = l.snapshot_date - 7
),
critic as (
    select distinct on (game_id) game_id, score, score_source
    from {{ ref('fact_critic_score') }}
    order by game_id, snapshot_date desc, score_source
),
owners as (
    select distinct on (game_id) game_id, owners_min, owners_max
    from {{ ref('fact_owner_estimate') }}
    order by game_id, snapshot_date desc
),
review_calc as (
    select
        game_id,
        total_reviews, total_positive, total_negative, review_score_desc,
        (total_positive + total_negative)::numeric as n,
        case when total_positive + total_negative > 0
             then total_positive::numeric / (total_positive + total_negative) end as p
    from reviews_latest
)
select
    g.game_id::bigint                                        as game_id,
    g.steam_appid::integer                                   as steam_appid,
    g.name::text                                             as name,
    g.slug::text                                             as slug,
    g.release_date::date                                     as release_date,
    g.is_free::boolean                                       as is_free,
    g.header_image_url::text                                 as header_image_url,
    g.tracking_group::text                                   as tracking_group,
    coalesce(ge.names, '{}')::text[]                         as genres_steam,
    '{}'::text[]                                             as genres_igdb,
    coalesce(co.developers, '{}')::text[]                    as developers,
    coalesce(co.publishers, '{}')::text[]                    as publishers,
    pl.win::boolean                                          as supports_windows,
    pl.mac::boolean                                          as supports_mac,
    pl.linux::boolean                                        as supports_linux,
    '{}'::text[]                                             as consoles,
    pn.currency::char(3)                                     as currency,
    pn.price::numeric(10, 2)                                 as current_price,
    pn.regular_price::numeric(10, 2)                         as regular_price,
    pn.discount_pct::smallint                                as discount_pct,
    lo.historical_low::numeric(10, 2)                        as historical_low,
    (pn.price <= lo.historical_low)::boolean                 as is_at_historical_low,
    (case when pn.price is not null then 'Steam' end)::text  as best_store,
    pn.price::numeric(10, 2)                                 as best_store_price,
    p.current_players::integer                               as current_players,
    round(p.avg_24h, 2)::numeric(12, 2)                      as avg_players_24h,
    p.peak_24h::integer                                      as peak_players_24h,
    round(p.avg_7d, 2)::numeric(12, 2)                       as avg_players_7d,
    (case when p.first_seen <= now() - interval '14 days' and p.avg_prev_7d > 0
          then round((p.avg_7d - p.avg_prev_7d) / p.avg_prev_7d, 4) end)::numeric(8, 4)
                                                             as player_growth_7d,
    r.total_reviews::integer                                 as review_total,
    r.total_positive::integer                                as review_positive,
    r.total_negative::integer                                as review_negative,
    round(r.p, 4)::numeric(5, 4)                             as review_positive_ratio,
    (case when r.n > 0 then round(
        (r.p + 1.96 ^ 2 / (2 * r.n)
         - 1.96 * sqrt((r.p * (1 - r.p) + 1.96 ^ 2 / (4 * r.n)) / r.n))
        / (1 + 1.96 ^ 2 / r.n), 4) end)::numeric(5, 4)       as review_wilson_score,
    r.review_score_desc::text                                as review_score_desc,
    (case when w.total_7d_ago is not null
          then round((r.total_reviews - w.total_7d_ago) / 7.0, 2) end)::numeric(10, 2)
                                                             as review_velocity_7d,
    cr.score::numeric(5, 2)                                  as critic_score,
    cr.score_source::text                                    as critic_score_source,
    ow.owners_min::bigint                                    as owners_min,
    ow.owners_max::bigint                                    as owners_max,
    now()::timestamptz                                       as data_as_of
from games g
left join genres ge using (game_id)
left join companies co using (game_id)
left join platforms pl using (game_id)
left join price_now pn using (game_id)
left join price_low lo using (game_id)
left join players p using (game_id)
left join review_calc r using (game_id)
left join reviews_week_ago w using (game_id)
left join critic cr using (game_id)
left join owners ow using (game_id)
