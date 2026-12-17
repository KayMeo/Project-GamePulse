-- /games/history/v2: mỗi lần giá đổi. Phần tử có timestamp = since là trạng thái tại mốc since.
-- Timestamp ITAD có offset (+01:00) → ::timestamptz chuyển đúng về UTC. Loại trùng giữa các lần lấy.
with src as (
    select
        r.request_key                                   as itad_id,
        r.params ->> 'country'                          as country_code,
        (h ->> 'timestamp')::timestamptz                as observed_at,
        (h -> 'shop' ->> 'id')::int                     as shop_id,
        h -> 'deal' -> 'price' ->> 'currency'           as currency,
        (h -> 'deal' -> 'price' ->> 'amountInt')::numeric / 100   as price,
        (h -> 'deal' -> 'regular' ->> 'amountInt')::numeric / 100 as regular_price,
        (h -> 'deal' ->> 'cut')::int                    as discount_pct,
        (h ->> 'timestamp')::timestamptz = (r.params ->> 'since')::timestamptz as is_since_anchor,
        r.fetched_at,
        r.run_id
    from {{ source('raw', 'api_response') }} r,
         jsonb_array_elements(r.payload) h
    where r.source = 'itad' and r.endpoint = 'history' and r.http_status = 200
      and h -> 'deal' is not null and jsonb_typeof(h -> 'deal') = 'object'
)
select distinct on (itad_id, shop_id, country_code, observed_at) *
from src
order by itad_id, shop_id, country_code, observed_at, fetched_at desc
