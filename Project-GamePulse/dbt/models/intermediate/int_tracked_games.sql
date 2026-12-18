{{ config(tags=['hourly']) }}
-- Danh sách game: admin.tracked_game khi bảng có dữ liệu (is_active lấy từ đó); ngược lại seed.
with admin_games as (
    select steam_appid, name, tracking_group, tracked_since, is_active
    from {{ source('admin', 'tracked_game') }}
),
seed_games as (
    select steam_appid, name, tracking_group, tracked_since, true as is_active
    from {{ ref('tracked_games') }}
    where not exists (select 1 from admin_games)
)
select * from admin_games
union all
select * from seed_games
