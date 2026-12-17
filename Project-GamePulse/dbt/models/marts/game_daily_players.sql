{{ config(tags=['hourly']) }}
-- 1 game × 1 ngày UTC. Giờ thiếu không nội suy; coverage_ratio = số giờ có dữ liệu / 24.
select
    game_id::bigint                                          as game_id,
    (observed_at at time zone 'UTC')::date                   as date,
    round(avg(player_count), 2)::numeric(12, 2)              as avg_players,
    max(player_count)::integer                               as peak_players,
    min(player_count)::integer                               as min_players,
    count(*)::smallint                                       as snapshot_count,
    round(count(*) / 24.0, 4)::numeric(5, 4)                 as coverage_ratio
from {{ ref('fact_player_snapshot') }}
group by 1, 2
