[
  (select_statement)
  (with_clause)
  (create_table)
  (case_expression)
  (struct_expression)
  (list_expression)
] @indent.begin

[
  ")"
  "]"
  "}"
  (keyword_end)
] @indent.end

[(comment) (string_literal) (dollar_quoted_string) (jinja_comment) (jinja_raw_block)] @indent.ignore
