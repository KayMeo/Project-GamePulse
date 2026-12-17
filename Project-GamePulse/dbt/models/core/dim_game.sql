{{ config(tags=['hourly']) }}
-- game_id = steam_appid: ổn định qua mỗi lần dựng lại (bảng được tạo lại toàn bộ).
with latest_details as (
    select distinct on (steam_appid) *
    from {{ ref('stg_steam__appdetails') }}
    order by steam_appid, snapshot_date desc
),
latest_ok as (   -- lần gần nhất có dữ liệu (để giữ tên/mô tả khi game bị gỡ)
    select distinct on (steam_appid) *
    from {{ ref('stg_steam__appdetails') }}
    where success
    order by steam_appid, snapshot_date desc
),
latest_items as (
    select distinct on (steam_appid) steam_appid, steam_release_at
    from {{ ref('stg_steam__store_items') }}
    where steam_release_at is not null
    order by steam_appid, snapshot_date desc
),
base as (
    select
        t.steam_appid,
        coalesce(o.name, t.name)                                    as name,
        coalesce((i.steam_release_at at time zone 'UTC')::date, o.release_date) as release_date,
        coalesce(o.is_free, false)                                  as is_free,
        coalesce(d.success, true)                                   as is_available,
        o.short_description,
        o.header_image_url,
        t.tracking_group,
        t.tracked_since,
        t.is_active,
        d.run_id
    from {{ ref('int_tracked_games') }} t
    left join latest_details d using (steam_appid)
    left join latest_ok o using (steam_appid)
    left join latest_items i using (steam_appid)
),
slugged as (
    select b.*,
           nullif({{ slugify('b.name') }}, '') as base_slug
    from base b
)
select
    steam_appid::bigint                         as game_id,
    steam_appid::integer                        as steam_appid,
    name::text                                  as name,
    (case
        when base_slug is null then 'app-' || steam_appid
        when count(*) over (partition by base_slug) > 1 then base_slug || '-' || steam_appid
        else base_slug
     end)::text                                 as slug,
    release_date::date                          as release_date,
    is_free::boolean                            as is_free,
    is_available::boolean                       as is_available,
    short_description::text                     as short_description,
    header_image_url::text                      as header_image_url,
    tracking_group::text                        as tracking_group,
    tracked_since::date                         as tracked_since,
    is_active::boolean                          as is_active,
    'steam'::text                               as _source,
    now()::timestamptz                          as _loaded_at,
    run_id::uuid                                as _run_id
from slugged
