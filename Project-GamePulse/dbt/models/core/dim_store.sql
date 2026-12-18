-- store_id = id shop của ITAD (Steam = 61), ổn định khi thêm store khác.
select * from (values
    (61::bigint, 'Steam', 61)
) as t(store_id, name, itad_shop_id)
