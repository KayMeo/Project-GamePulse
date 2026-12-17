-- /games/prices/v3: deal Steam (shop 61) tại mỗi lần lấy. Tiền dùng amountInt (cent).
select
    g ->> 'id'                                                as itad_id,
    (d -> 'shop' ->> 'id')::int                               as shop_id,
    r.params ->> 'country'                                    as country_code,
    d -> 'price' ->> 'currency'                               as currency,
    (d -> 'price' ->> 'amountInt')::numeric / 100             as price,
    (d -> 'regular' ->> 'amountInt')::numeric / 100           as regular_price,
    (d ->> 'cut')::int                                        as discount_pct,
    (d ->> 'timestamp')::timestamptz                          as deal_since,
    (g -> 'historyLow' -> 'all' ->> 'amountInt')::numeric / 100 as history_low_all,
    r.fetched_at,
    r.run_id
from {{ source('raw', 'api_response') }} r,
     jsonb_array_elements(r.payload) g,
     jsonb_array_elements(g -> 'deals') d
where r.source = 'itad' and r.endpoint = 'prices' and r.http_status = 200
  and (d -> 'shop' ->> 'id')::int = 61
