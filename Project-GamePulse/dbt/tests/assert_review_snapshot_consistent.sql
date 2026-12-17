{{ config(severity='warn') }}
-- D-040: tổng từ GetItems, positive/negative từ GetAppReviews → được lệch;
-- chỉ cảnh báo khi lệch > 5% (đã biết: Dota 2, CS2).
select game_id, snapshot_date, total_positive, total_negative, total_reviews
from {{ ref('fact_review_snapshot') }}
where total_reviews > 0
  and abs(total_positive + total_negative - total_reviews) > 0.05 * total_reviews
