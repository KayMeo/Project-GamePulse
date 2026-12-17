{#- Ngày UTC của một timestamptz (không phụ thuộc TimeZone của phiên). -#}
{% macro utc_date(col) -%}
    (({{ col }}) at time zone 'UTC')::date
{%- endmacro %}

{#- Ngày phát hành dạng chữ của appdetails: "Dec 9, 2020" | "9 Dec, 2020". Không parse được → null. -#}
{% macro parse_steam_date(col) -%}
    case
        when {{ col }} ~ '^[A-Za-z]{3} [0-9]{1,2}, [0-9]{4}$' then to_date({{ col }}, 'Mon DD, YYYY')
        when {{ col }} ~ '^[0-9]{1,2} [A-Za-z]{3}, [0-9]{4}$' then to_date({{ col }}, 'DD Mon, YYYY')
    end
{%- endmacro %}

{#- Slug từ tên: chữ thường, ký tự khác a-z0-9 → "-". -#}
{% macro slugify(col) -%}
    trim(both '-' from regexp_replace(lower({{ col }}), '[^a-z0-9]+', '-', 'g'))
{%- endmacro %}
