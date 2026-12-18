-- M-N03: so giá các store với Steam. Hiện chỉ theo dõi Steam (ITAD shop 61) → 1 dòng, gap = 0.
with cur as (
    select h.game_id, h.store_id, h.price
    from {{ ref('fact_price_history') }} h
    join {{ ref('dim_game') }} g on g.game_id = h.game_id and g.is_active
    where h.is_current and h.country_code = 'US'
),
steam as (select game_id, price from cur where store_id = 61)
select
    s.name::text                                                                as store_name,
    count(c.game_id)::integer                                                   as games_listed,
    count(*) filter (where c.price < st.price)::integer                         as games_cheaper_than_steam,
    round(100.0 * count(*) filter (where c.price < st.price)
          / nullif(count(c.game_id), 0), 2)::numeric(5, 2)                      as pct_cheaper,
    round(avg(100.0 * (st.price - c.price) / nullif(st.price, 0))
          filter (where s.store_id <> 61), 2)::numeric(6, 2)                    as avg_gap_pct
from {{ ref('dim_store') }} s
join cur c on c.store_id = s.store_id
left join steam st on st.game_id = c.game_id
group by s.store_id, s.name
