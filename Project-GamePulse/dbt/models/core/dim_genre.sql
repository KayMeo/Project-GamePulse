-- Taxonomy steam: genre_id = id thể loại của Steam (ổn định). IGDB sau này: 1.000.000 + id.
select distinct on (genre_id)
    (g ->> 'id')::bigint     as genre_id,
    'steam'::text            as taxonomy,
    (g ->> 'description')::text as name
from {{ ref('stg_steam__appdetails') }} a,
     jsonb_array_elements(a.genres) g
where a.success and jsonb_typeof(a.genres) = 'array'
order by genre_id, a.snapshot_date desc
