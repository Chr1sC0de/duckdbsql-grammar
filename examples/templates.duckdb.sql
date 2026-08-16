{% if enabled -%}
SELECT {column} AS {{ alias }},
       'user_{user_id}' AS label
FROM {{ schema }}.table_{{ suffix }}
{# Keep this filter optional in the rendered query. #}
WHERE tenant_id = {{ tenant_id }}
  AND amount > {minimum:{width}.{precision}f};
{% endif %}
