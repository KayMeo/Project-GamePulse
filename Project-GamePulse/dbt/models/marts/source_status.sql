{{ config(materialized='view', tags=['hourly']) }}
-- Trang Data Sources: 1 dòng / nguồn. status: failing (lần chạy gần nhất lỗi) | stale (quá ngưỡng
-- hoặc chưa từng chạy) | ok. dq_tests_*: kết quả test dbt lần build trước (ops.data_quality_result).
with src(source, flow_name, freshness_threshold) as (
    values
        ('steam_players', 'ingest_players_hourly', interval '3 hours'),
        ('steam_store',   'ingest_store_daily',    interval '36 hours'),
        ('steam_reviews', 'ingest_reviews_daily',  interval '36 hours'),
        ('itad',          'ingest_itad_daily',     interval '36 hours'),
        ('igdb',          'ingest_igdb_weekly',    interval '8 days'),
        ('steamspy',      'ingest_steamspy_weekly', interval '8 days')
),
runs as (
    select r.*, row_number() over (partition by flow_name order by started_at desc) as rn
    from {{ source('ops', 'pipeline_run') }} r
    where r.status <> 'running'
),
last_run as (select * from runs where rn = 1),
last_ok as (
    select flow_name, max(finished_at) as last_success_at
    from {{ source('ops', 'pipeline_run') }}
    where status in ('success', 'success_with_errors')
    group by 1
),
active as (select count(*) as n from {{ ref('dim_game') }} where is_active),
match as (
    select source, count(distinct game_id)::numeric / nullif((select n from active), 0) as rate
    from {{ ref('game_source_map') }}
    group by 1
),
dq_run as (
    select run_id from {{ source('ops', 'data_quality_result') }}
    order by checked_at desc limit 1
),
dq as (
    select
        case
            when model ~ 'itad|price' then 'itad'
            when model ~ 'player' then 'steam_players'
            when model ~ 'review' then 'steam_reviews'
            when model ~ 'appdetails|store_items|dim_game|genre|company|platform|critic' then 'steam_store'
        end as source,
        count(*) filter (where status = 'pass') as passed,
        count(*) filter (where status <> 'pass') as failed
    from {{ source('ops', 'data_quality_result') }}
    where run_id = (select run_id from dq_run)
    group by 1
)
select
    s.source::text                                                as source,
    ok.last_success_at::timestamptz                               as last_success_at,
    s.freshness_threshold::interval                               as freshness_threshold,
    (case
        when lr.status = 'failed' then 'failing'
        when ok.last_success_at is null
          or ok.last_success_at < now() - s.freshness_threshold then 'stale'
        else 'ok'
     end)::text                                                   as status,
    lr.records_loaded::integer                                    as records_last_run,
    round(m.rate, 4)::numeric(5, 4)                               as match_rate,
    dq.passed::integer                                            as dq_tests_passed,
    dq.failed::integer                                            as dq_tests_failed
from src s
left join last_run lr on lr.flow_name = s.flow_name
left join last_ok ok on ok.flow_name = s.flow_name
left join match m on m.source = s.source
left join dq on dq.source = s.source
