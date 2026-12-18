{{ config(tags=['hourly']) }}
-- 1 thể loại × 1 ngày. Một game tính vào MỌI thể loại của nó (D-039), nên reach không cộng thành 100%.
-- growth_7d: TB volume 7 ngày gần nhất so với 7 ngày trước đó; NULL nếu thể loại chưa đủ 14 ngày dữ liệu.
with daily as (
    select gdp.game_id, gdp.date, gdp.avg_players
    from {{ ref('game_daily_players') }} gdp
    join {{ ref('dim_game') }} g on g.game_id = gdp.game_id and g.is_active
),
total as (
    select date, sum(avg_players) as total_volume from daily group by 1
),
genre_games as (
    select bg.genre_id, count(*) as games_count
    from {{ ref('bridge_game_genre') }} bg
    join {{ ref('dim_game') }} g on g.game_id = bg.game_id and g.is_active
    group by 1
),
by_genre as (
    select bg.genre_id, d.date,
           sum(d.avg_players)                                           as player_volume,
           percentile_cont(0.5) within group (order by d.avg_players)   as median_game_players
    from daily d
    join {{ ref('bridge_game_genre') }} bg using (game_id)
    group by 1, 2
),
windowed as (
    select b.*,
           avg(player_volume) over (partition by genre_id order by date
                                    rows between 6 preceding and current row)  as vol_7d,
           avg(player_volume) over (partition by genre_id order by date
                                    rows between 13 preceding and 7 preceding) as vol_prev_7d,
           count(*) over (partition by genre_id order by date
                          rows between 13 preceding and current row)           as days_in_window
    from by_genre b
)
select
    g.taxonomy::text                                             as taxonomy,
    w.genre_id::bigint                                           as genre_id,
    g.name::text                                                 as genre_name,
    w.date::date                                                 as date,
    coalesce(gg.games_count, 0)::integer                         as games_count,
    round(w.player_volume, 2)::numeric(14, 2)                    as player_volume,
    round(w.player_volume / nullif(t.total_volume, 0), 4)::numeric(5, 4) as player_reach,
    round(w.median_game_players::numeric, 2)::numeric(12, 2)     as median_game_players,
    (case when w.days_in_window >= 14 and w.vol_prev_7d > 0
          then round((w.vol_7d - w.vol_prev_7d) / w.vol_prev_7d, 4) end)::numeric(8, 4)
                                                                 as growth_7d
from windowed w
join {{ ref('dim_genre') }} g using (genre_id)
join total t using (date)
left join genre_games gg using (genre_id)
