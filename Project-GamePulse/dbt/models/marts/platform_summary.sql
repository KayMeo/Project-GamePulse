-- % game đang theo dõi hỗ trợ mỗi nền tảng (M-N01). Console: Phiên 4 (IGDB).
with total as (select count(*) as n from {{ ref('dim_game') }} where is_active)
select
    p.code::text                                                     as platform_code,
    p.name::text                                                     as platform_name,
    p.platform_type::text                                            as platform_type,
    count(g.game_id)::integer                                        as games_count,
    round(100.0 * count(g.game_id) / nullif((select n from total), 0), 2)::numeric(5, 2) as share_pct
from {{ ref('dim_platform') }} p
left join {{ ref('bridge_game_platform') }} bp using (platform_id)
left join {{ ref('dim_game') }} g on g.game_id = bp.game_id and g.is_active
group by 1, 2, 3
