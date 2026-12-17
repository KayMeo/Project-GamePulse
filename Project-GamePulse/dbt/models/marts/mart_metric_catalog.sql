-- marts.metric_catalog (hợp đồng) từ seed metric_catalog.csv.
{{ config(alias='metric_catalog') }}
select
    metric_code::text as metric_code,
    name::text        as name,
    label::text       as label,
    nullif(source, '')::text  as source,
    nullif(formula, '')::text as formula,
    nullif(min_data, '')::text as min_data
from {{ ref('metric_catalog') }}
