{{ config(tags=['hourly']) }}
-- Top 100 game đang giảm giá: mức giảm cao nhất, hoà thì điểm Wilson cao hơn.
select
    (row_number() over (order by discount_pct desc, review_wilson_score desc nulls last,
                                 game_id))::integer       as rank,
    game_id::bigint                                       as game_id,
    name::text                                            as name,
    best_store::text                                      as store_name,
    currency::char(3)                                     as currency,
    current_price::numeric(10, 2)                         as current_price,
    regular_price::numeric(10, 2)                         as regular_price,
    discount_pct::smallint                                as discount_pct,
    historical_low::numeric(10, 2)                        as historical_low,
    is_at_historical_low::boolean                         as is_at_historical_low,
    review_positive_ratio::numeric(5, 4)                  as review_positive_ratio
from {{ ref('game_summary') }}
where discount_pct > 0 and current_price is not null
order by rank
limit 100
