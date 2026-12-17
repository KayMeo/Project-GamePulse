-- Mọi lần quan sát giá Steam (store ITAD 61, US/USD): log lịch sử ITAD + giá hiện tại ITAD
-- + appdetails hằng ngày. Dùng để dựng SCD2 core.fact_price_history.
with itad_map as (
    select steam_appid, source_game_id as itad_id
    from {{ ref('int_game_source_matching') }}
    where source = 'itad'
),
itad_history as (
    select m.steam_appid, h.shop_id as store_id, h.country_code, h.currency,
           h.price, h.regular_price, h.discount_pct, h.observed_at, 'itad' as source
    from {{ ref('stg_itad__price_history') }} h
    join itad_map m using (itad_id)
),
itad_current as (
    -- deal_since = lúc giá hiện tại bắt đầu; fetched_at = lúc xác nhận còn đúng
    select m.steam_appid, p.shop_id, p.country_code, p.currency, p.price, p.regular_price,
           p.discount_pct, t.observed_at, 'itad' as source
    from {{ ref('stg_itad__prices') }} p
    join itad_map m using (itad_id)
    cross join lateral (values (p.deal_since), (p.fetched_at)) t(observed_at)
    where t.observed_at is not null
),
steam_store as (
    select a.steam_appid, 61 as store_id, 'US' as country_code,
           coalesce(a.currency, 'USD') as currency,
           case when a.is_free then 0 else a.price end          as price,
           case when a.is_free then 0 else a.regular_price end  as regular_price,
           case when a.is_free then 0 else a.discount_pct end   as discount_pct,
           a.fetched_at as observed_at, 'steam' as source
    from {{ ref('stg_steam__appdetails') }} a
    where a.success and (a.is_free or a.price is not null)
)
select o.*
from (
    select * from itad_history
    union all select * from itad_current
    union all select * from steam_store
) o
join {{ ref('int_tracked_games') }} t using (steam_appid)
where o.price is not null and o.regular_price is not null and o.discount_pct is not null
