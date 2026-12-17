-- Histogram giá hiện tại (Steam, USD) và mức giảm. Khoảng nửa mở [min, max).
with b(bucket_type, bucket_label, bucket_min, bucket_max, ord) as (
    values
        ('price', 'Free',     0.00,  0.00, 1),
        ('price', '$0–5',     0.01,  5.00, 2),
        ('price', '$5–10',    5.00, 10.00, 3),
        ('price', '$10–20',  10.00, 20.00, 4),
        ('price', '$20–30',  20.00, 30.00, 5),
        ('price', '$30–40',  30.00, 40.00, 6),
        ('price', '$40–60',  40.00, 60.00, 7),
        ('price', '$60+',    60.00,  null, 8),
        ('discount', '0%',       0,    0, 1),
        ('discount', '1–25%',    1,   25, 2),
        ('discount', '25–50%',  25,   50, 3),
        ('discount', '50–75%',  50,   75, 4),
        ('discount', '75–100%', 75,  null, 5)
),
gs as (
    select current_price, discount_pct from {{ ref('game_summary') }}
    where current_price is not null
)
select
    b.bucket_type::text                    as bucket_type,
    b.bucket_label::text                   as bucket_label,
    b.bucket_min::numeric(10, 2)           as bucket_min,
    b.bucket_max::numeric(10, 2)           as bucket_max,
    (select count(*) from gs where
        case
            when b.bucket_type = 'price' and b.bucket_max = 0 then gs.current_price = 0
            when b.bucket_type = 'price' then gs.current_price >= b.bucket_min
                 and (b.bucket_max is null or gs.current_price < b.bucket_max)
            when b.bucket_max = 0 then gs.discount_pct = 0
            else gs.discount_pct >= b.bucket_min
                 and (b.bucket_max is null or gs.discount_pct < b.bucket_max)
        end)::integer                      as games_count
from b
