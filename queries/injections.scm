((python_expression) @injection.content
  (#set! injection.language "python"))

([
  (jinja_expression)
  (jinja_statement)
  (jinja_comment)
  (jinja_raw_block)
] @injection.content
  (#set! injection.language "jinja")
  (#set! injection.combined)
  (#set! injection.include-children))
