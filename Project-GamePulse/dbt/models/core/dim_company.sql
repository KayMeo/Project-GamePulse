-- Công ty từ appdetails (developers/publishers). company_id = băm ổn định của tên.
with names as (
    select distinct trim(n #>> '{}') as name
    from {{ ref('stg_steam__appdetails') }} a,
         jsonb_array_elements(coalesce(a.developers, '[]') || coalesce(a.publishers, '[]')) n
    where a.success and trim(n #>> '{}') <> ''
)
select
    ('x' || substr(md5(name), 1, 15))::bit(60)::bigint as company_id,
    name::text                                         as name,
    null::bigint                                       as igdb_company_id
from names
