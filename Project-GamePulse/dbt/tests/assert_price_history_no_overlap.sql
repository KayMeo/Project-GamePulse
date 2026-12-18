-- SCD2: các khoảng liền nhau, không chồng lấn; valid_from < valid_to.
select *
from (
    select h.*,
           lead(valid_from) over (partition by game_id, store_id, country_code
                                  order by valid_from) as next_from
    from {{ ref('fact_price_history') }} h
) t
where (valid_to is not null and valid_from >= valid_to)
   or (next_from is not null and valid_to is distinct from next_from)
