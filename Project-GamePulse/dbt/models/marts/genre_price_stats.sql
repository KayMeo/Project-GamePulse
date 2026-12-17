-- 1 thể loại: phân bố GIÁ GỐC của game trả phí (M-M05), số game đang giảm, % tích cực trung vị.
with g as (
    select unnest(genres_steam) as genre_name, gs.*
    from {{ ref('game_summary') }} gs
)
select
    'steam'::text                                                          as taxonomy,
    genre_name::text                                                       as genre_name,
    count(*)::integer                                                      as games_count,
    count(*) filter (where not is_free and regular_price > 0)::integer     as paid_games_count,
    min(regular_price) filter (where not is_free and regular_price > 0)::numeric(10, 2) as price_min,
    (percentile_cont(0.25) within group (order by regular_price)
        filter (where not is_free and regular_price > 0))::numeric(10, 2)  as price_p25,
    (percentile_cont(0.5) within group (order by regular_price)
        filter (where not is_free and regular_price > 0))::numeric(10, 2)  as price_median,
    (percentile_cont(0.75) within group (order by regular_price)
        filter (where not is_free and regular_price > 0))::numeric(10, 2)  as price_p75,
    max(regular_price) filter (where not is_free and regular_price > 0)::numeric(10, 2) as price_max,
    count(*) filter (where discount_pct > 0)::integer                      as on_sale_count,
    round(avg(discount_pct) filter (where discount_pct > 0), 2)::numeric(5, 2) as avg_discount_on_sale,
    (percentile_cont(0.5) within group (order by review_positive_ratio))::numeric(5, 4)
                                                                           as median_positive_ratio
from g
group by 1, 2
