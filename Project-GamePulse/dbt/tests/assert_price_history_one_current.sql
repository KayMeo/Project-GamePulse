-- SCD2: mỗi (game, store, vùng) có đúng 1 dòng hiện tại.
select game_id, store_id, country_code, count(*) filter (where is_current) as n_current
from {{ ref('fact_price_history') }}
group by 1, 2, 3
having count(*) filter (where is_current) <> 1
