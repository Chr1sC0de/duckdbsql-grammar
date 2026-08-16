[(comment) (line_comment) (block_comment)] @comment
(jinja_comment) @comment
(jinja_statement) @keyword.directive
(jinja_raw_block) @string.special
(template_delimiter) @punctuation.special

[(string_literal) (dollar_quoted_string) (bit_string_literal) (hex_string_literal)] @string
(number_literal) @number
[(boolean_literal) (null_literal)] @constant.builtin
(parameter) @variable.parameter

(identifier) @variable
(templated_identifier) @variable
(function_call function: (qualified_name (identifier) @function))
(function_call function: (qualified_name (templated_identifier) @function))
(table_name name: (qualified_name (identifier) @type))
(table_name name: (qualified_name (templated_identifier) @type))
(alias_clause alias: (identifier) @variable.parameter)
(alias_clause alias: (templated_identifier) @variable.parameter)
(type) @type

[
  (keyword_select) (keyword_from) (keyword_where) (keyword_group)
  (keyword_by) (keyword_having) (keyword_qualify) (keyword_order)
  (keyword_limit) (keyword_offset) (keyword_with) (keyword_recursive)
  (keyword_as) (keyword_distinct) (keyword_all) (keyword_union)
  (keyword_intersect) (keyword_except) (keyword_values) (keyword_window)
  (keyword_partition) (keyword_over) (keyword_filter) (keyword_within)
  (keyword_pivot) (keyword_pivot_wider) (keyword_unpivot)
  (keyword_create) (keyword_alter) (keyword_drop) (keyword_table)
  (keyword_view) (keyword_schema) (keyword_index) (keyword_sequence)
  (keyword_type) (keyword_macro) (keyword_secret) (keyword_constraint)
  (keyword_primary) (keyword_key) (keyword_unique) (keyword_references)
  (keyword_insert) (keyword_update) (keyword_delete) (keyword_merge)
  (keyword_into) (keyword_set) (keyword_returning) (keyword_conflict)
  (keyword_matched) (keyword_then) (keyword_when) (keyword_do)
  (keyword_copy) (keyword_attach) (keyword_detach) (keyword_export)
  (keyword_import) (keyword_load) (keyword_install) (keyword_pragma)
  (keyword_show) (keyword_describe) (keyword_summarize) (keyword_explain)
  (keyword_analyze) (keyword_vacuum) (keyword_checkpoint)
  (keyword_prepare) (keyword_execute) (keyword_deallocate)
  (keyword_begin) (keyword_commit) (keyword_rollback) (keyword_transaction)
  (keyword_case) (keyword_else) (keyword_end) (keyword_cast)
  (keyword_try_cast) (keyword_interval) (keyword_default)
  (keyword_action) (keyword_add) (keyword_always) (keyword_anti) (keyword_asc) (keyword_asof)
  (keyword_bernoulli) (keyword_cache) (keyword_call) (keyword_cascade) (keyword_centuries) (keyword_century)
  (keyword_chain) (keyword_check) (keyword_collate) (keyword_column) (keyword_comment) (keyword_committed)
  (keyword_cross) (keyword_cube) (keyword_current) (keyword_cycle) (keyword_data) (keyword_database)
  (keyword_databases) (keyword_day) (keyword_days) (keyword_decade) (keyword_decades) (keyword_deferrable)
  (keyword_desc) (keyword_exclude) (keyword_exists) (keyword_extensions) (keyword_first) (keyword_following)
  (keyword_for) (keyword_force) (keyword_foreign) (keyword_freeze) (keyword_full) (keyword_generated)
  (keyword_global) (keyword_grouping) (keyword_groups) (keyword_hour) (keyword_hours) (keyword_if)
  (keyword_ignore) (keyword_include) (keyword_increment) (keyword_inner) (keyword_isolation) (keyword_join)
  (keyword_last) (keyword_left) (keyword_level) (keyword_local) (keyword_match) (keyword_materialized)
  (keyword_maxvalue) (keyword_microsecond) (keyword_microseconds) (keyword_millennia) (keyword_millennium) (keyword_millisecond)
  (keyword_milliseconds) (keyword_minute) (keyword_minutes) (keyword_minvalue) (keyword_month) (keyword_months)
  (keyword_name) (keyword_natural) (keyword_no) (keyword_none) (keyword_nothing) (keyword_nulls)
  (keyword_on) (keyword_only) (keyword_others) (keyword_outer) (keyword_owned) (keyword_partial)
  (keyword_percent) (keyword_persistent) (keyword_positional) (keyword_preceding) (keyword_quarter) (keyword_quarters)
  (keyword_range) (keyword_read) (keyword_release) (keyword_rename) (keyword_repeatable) (keyword_replace)
  (keyword_reservoir) (keyword_reset) (keyword_respect) (keyword_restrict) (keyword_right) (keyword_rollup)
  (keyword_row) (keyword_rows) (keyword_sample) (keyword_savepoint) (keyword_second) (keyword_seconds)
  (keyword_seed) (keyword_semi) (keyword_serializable) (keyword_session) (keyword_sets) (keyword_simple)
  (keyword_source) (keyword_start) (keyword_stored) (keyword_system) (keyword_tables) (keyword_target)
  (keyword_temp) (keyword_temporary) (keyword_ties) (keyword_to) (keyword_truncate) (keyword_unbounded)
  (keyword_uncommitted) (keyword_unknown) (keyword_use) (keyword_using) (keyword_variable) (keyword_virtual)
  (keyword_week) (keyword_weeks) (keyword_without) (keyword_work) (keyword_write) (keyword_year)
  (keyword_years) (keyword_zone)
] @keyword

[
  (keyword_and) (keyword_or) (keyword_not) (keyword_is)
  (keyword_in) (keyword_between) (keyword_like) (keyword_ilike)
  (keyword_glob) (keyword_similar) (keyword_escape)
] @keyword.operator

[
  (keyword_boolean) (keyword_bool) (keyword_tinyint) (keyword_smallint)
  (keyword_integer) (keyword_int) (keyword_bigint) (keyword_hugeint)
  (keyword_utinyint) (keyword_usmallint) (keyword_uinteger) (keyword_ubigint)
  (keyword_uhugeint) (keyword_float) (keyword_real) (keyword_double)
  (keyword_decimal) (keyword_numeric) (keyword_varchar) (keyword_char)
  (keyword_text) (keyword_date) (keyword_time) (keyword_timestamp)
  (keyword_timestamptz) (keyword_blob) (keyword_uuid)
  (keyword_json) (keyword_struct) (keyword_map)
  (keyword_enum) (keyword_variant) (keyword_varint) (keyword_array)
  (keyword_bit) (keyword_bitstring) (keyword_bpchar) (keyword_bytea)
  (keyword_character) (keyword_datetime) (keyword_dec) (keyword_geometry)
  (keyword_long) (keyword_short) (keyword_signed) (keyword_timetz)
  (keyword_varying)
] @type.builtin

(interval_type (keyword_interval) @type.builtin)
(union_type (keyword_union) @type.builtin)

[
  "+" "-" "*" "/" "//" "%" "**" "=" "==" "!=" "<>"
  "<" "<=" ">" ">=" "&" "|" "#" "<<" ">>" "||" "->" "->>"
  "::" ":=" "=>"
] @operator

[(custom_operator) (unary_operator)] @operator

["(" ")" "[" "]" "{" "}"] @punctuation.bracket
["," ";" "." ":"] @punctuation.delimiter
