-- Trải SCD2 theo ngày UTC (vẽ step line): giá của ngày = trạng thái cuối ngày (hôm nay: hiện tại).
with spans as (
    select h.*,
           (valid_from at time zone 'UTC')::date                                 as d_from,
           (coalesce(valid_to, now()) at time zone 'UTC')::date                  as d_to
    from {{ ref('fact_price_history') }} h
),
days as (
    select s.*, d::date as date
    from spans s,
         generate_series(s.d_from, s.d_to, interval '1 day') d
)
select distinct on (game_id, store_id, country_code, date)
    d.game_id::bigint                  as game_id,
    d.store_id::bigint                 as store_id,
    st.name::text                      as store_name,
    d.country_code::char(2)            as country_code,
    d.date::date                       as date,
    d.currency::char(3)                as currency,
    d.price::numeric(10, 2)            as price,
    d.regular_price::numeric(10, 2)    as regular_price,
    d.discount_pct::smallint           as discount_pct
from days d
join {{ ref('dim_store') }} st using (store_id)
order by game_id, store_id, country_code, date, valid_from desc
