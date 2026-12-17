-- SCD Type 2, dựng lại toàn bộ mỗi lần (D-032). 1 dòng = 1 khoảng giá không đổi.
{{ config(post_hook=[
    "create index on {{ this }} (game_id, store_id, country_code, valid_from)",
    "create unique index on {{ this }} (game_id, store_id, country_code) where is_current",
]) }}

with obs as (
    select steam_appid, store_id, country_code, currency, price, regular_price, discount_pct,
           observed_at, source
    from {{ ref('int_price_observations') }}
),
ordered as (
    select o.*,
           lag(price)         over w as prev_price,
           lag(regular_price) over w as prev_regular,
           lag(discount_pct)  over w as prev_discount,
           lag(currency)      over w as prev_currency
    from obs o
    window w as (partition by steam_appid, store_id, country_code
                 order by observed_at, source)
),
changes as (
    select *
    from ordered
    where prev_price is null
       or price is distinct from prev_price
       or regular_price is distinct from prev_regular
       or discount_pct is distinct from prev_discount
       or currency is distinct from prev_currency
),
dedup as (   -- 2 nguồn cùng thời điểm → giữ 1
    select distinct on (steam_appid, store_id, country_code, observed_at) *
    from changes
    order by steam_appid, store_id, country_code, observed_at, source
),
scd as (
    select d.*,
           lead(observed_at) over (partition by steam_appid, store_id, country_code
                                   order by observed_at) as next_from
    from dedup d
)
select
    row_number() over (order by steam_appid, store_id, country_code, observed_at)::bigint
                                        as price_history_id,
    steam_appid::bigint                 as game_id,
    store_id::bigint                    as store_id,
    country_code::char(2)               as country_code,
    currency::char(3)                   as currency,
    price::numeric(10, 2)               as price,
    regular_price::numeric(10, 2)       as regular_price,
    discount_pct::smallint              as discount_pct,
    observed_at::timestamptz            as valid_from,
    next_from::timestamptz              as valid_to,
    (next_from is null)::boolean        as is_current,
    source::text                        as _source,
    now()::timestamptz                  as _loaded_at,
    null::uuid                          as _run_id
from scd
