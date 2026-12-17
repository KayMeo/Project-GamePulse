{{ config(tags=['hourly']) }}
-- 1 game × 1 giờ (UTC). Chỉ response hợp lệ (result = 1); lỗi không có dòng.
with src as (
    select
        request_key::int                                     as steam_appid,
        date_trunc('hour', fetched_at at time zone 'UTC') at time zone 'UTC' as observed_at,
        (payload -> 'response' ->> 'player_count')::int      as player_count,
        fetched_at,
        run_id
    from {{ source('raw', 'api_response') }}
    where source = 'steam_web_api'
      and endpoint = 'current_players'
      and http_status = 200
      and payload -> 'response' ->> 'result' = '1'
      and payload -> 'response' ? 'player_count'
)
select distinct on (steam_appid, observed_at) *
from src
order by steam_appid, observed_at, fetched_at desc
