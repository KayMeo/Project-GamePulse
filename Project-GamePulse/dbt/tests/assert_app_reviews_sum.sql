-- GetAppReviews: positive + negative = total (số chính xác của Steam).
select * from {{ ref('stg_steam__app_reviews') }}
where total_positive + total_negative <> total_reviews
