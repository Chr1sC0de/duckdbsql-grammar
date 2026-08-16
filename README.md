# tree-sitter-duckdbsql

An unofficial Tree-sitter grammar for DuckDB 1.5.4 SQL, with editor parsing and Neovim
highlighting support. It parses FROM-first queries, `PIVOT`/`UNPIVOT`, `ASOF JOIN`, `QUALIFY`, star `EXCLUDE`/`REPLACE`/`RENAME`, nested types and literals,
macros, secrets, `MERGE`, `COPY`, and database utility statements.

> **Development status:** This project was fully vibe-coded.

The grammar tracks DuckDB tag `v1.5.4` at commit
`08e34c447bae34eaee3723cac61f2878b6bdf787`. It does not parse runtime syntax
registered by extensions. The repository includes the C parser, external
scanner, and editor queries; it does not include language bindings.

## Build and test

Regeneration and tests require Node.js and a C compiler. The generated C parser
is committed, so consumers do not need Node.js.

```sh
npm install
npm run generate
npm test
npm run test:queries
npm run parse:examples
```

The external scanner handles nested block comments, tagged or untagged
dollar-quoted strings, balanced Python f-string fields, and Jinja template
regions. SQL keywords are case-insensitive. Corpus fixtures cover queries and
expressions, DDL, DML, utility statements, templates, lexical state, and
incomplete-input recovery.

## Python f-strings and Jinja

The grammar parses the SQL content inside a Python f-string, not the surrounding
Python source. Replacement fields can stand in for expressions and names or
appear inside SQL strings and quoted identifiers:

```sql
SELECT {column}, 'user_{user_id}'
FROM {schema}.table_{suffix}
WHERE amount > {minimum:{width}.{precision}f};
```

Jinja expressions, control tags, comments, raw blocks, and `-`/`+` whitespace
control are recognized. Control tags and comments are extras, allowing the SQL
on either side to retain its DuckDB structure:

```sql
{% if enabled -%}
SELECT {{ column }} FROM {{ schema }}.events
WHERE tenant_id = {{ tenant_id }}
{% endif %}
```

`queries/injections.scm` injects `python` into replacement-field bodies and
`jinja` into template regions when those parsers are installed. Because the
DuckDB parser has no host-language mode, `{{ value }}` always has Jinja
precedence. DuckDB struct literals retain precedence for quoted-key forms such
as `{'name': value}`; `struct_pack(name := value)` is unaffected. Arbitrary
Jinja branches that do not combine into a valid SQL token stream may still
produce localized `ERROR` nodes.

## Neovim

Compile a shared parser that Neovim can load:

```sh
cc -shared -fPIC -Isrc src/parser.c src/scanner.c -o duckdbsql.so
```

Then install `queries/*.scm` as `queries/duckdbsql/*.scm` in a Neovim runtime
directory, register the shared object, and start Tree-sitter for the `duckdbsql`
filetype:

```lua
vim.filetype.add({
  extension = { duckdbsql = "duckdbsql" },
  pattern = {
    [".*%.duckdb%.sql"] = "duckdbsql",
    [".*%.duckdbsql.j2"] = "duckdbsql",
    [".*%.duckdbsql.jinja"] = "duckdbsql",
  },
})

vim.treesitter.language.add("duckdbsql", {
  path = "/absolute/path/to/tree-sitter-duckdbsql/duckdbsql.so",
})

vim.api.nvim_create_autocmd("FileType", {
  pattern = "duckdbsql",
  callback = function() vim.treesitter.start(0, "duckdbsql") end,
})
```

For a parser-manager integration, use this repository as the parser source,
compile `src/parser.c` and `src/scanner.c`, and install `queries/*.scm` under
`queries/duckdbsql/` in the Neovim runtime.

The extra patterns keep Jinja-templated DuckDB files on the `duckdbsql`
filetype, allowing this grammar to parse both the SQL and its template regions.

With
[tree-sitter-manager.nvim](https://github.com/romus204/tree-sitter-manager.nvim),
register the canonical parser name and a clone-relative query path. The current
Neovim setup uses the manager's `develop` branch alongside the `main` branch of
`nvim-treesitter`:

```lua
local languages = {
  -- Other parsers...
  "sql",
  "duckdbsql",
}

vim.filetype.add({
  extension = { duckdbsql = "duckdbsql" },
  pattern = {
    [".*%.duckdb%.sql"] = "duckdbsql",
    [".*%.duckdbsql.j2"] = "duckdbsql",
    [".*%.duckdbsql.jinja"] = "duckdbsql",
  },
})

require("tree-sitter-manager").setup({
  languages = {
    duckdbsql = {
      install_info = {
        url = "https://github.com/Chr1sC0de/duckdbsql-grammar",
        queries = "queries",
      },
    },
  },
  auto_install = true,
  ensure_installed = languages,
})

vim.api.nvim_create_autocmd("FileType", {
  pattern = languages,
  callback = function(args)
    vim.treesitter.start(args.buf)
  end,
})
```

The manager installs through a Git clone, so generated parser files must be
committed before installing from a local repository. The manager language must
remain `duckdbsql`, matching the exported `tree_sitter_duckdbsql` C symbol.

To inject DuckDB SQL into Python strings, extend the Python injection query at
`~/.config/nvim/queries/python/injections.scm`:

```scm
; extends

((string
  (string_start)
  (string_content) @marker @injection.content
  [
    (string_content) @injection.content
    (interpolation) @injection.content
  ]*
  (string_end))
  (#match? @marker "/[*][[:space:]]*[dD][uU][cC][kK][dD][bB][sS][qQ][lL][[:space:]]*[*]/")
  (#set! injection.language "duckdbsql")
  (#set! injection.include-children))
```

This activates for a Python string whose first content contains a
case-insensitive `/* duckdbsql */` marker, including f-strings:

```python
query = f"""/* duckdbsql */
SELECT * FROM events WHERE tenant_id = {tenant_id}
"""
```

## Parse-tree policy

The tree is DuckDB-native rather than PostgreSQL-compatible. Statements,
clauses, DuckDB extensions, literals, and types have named nodes. Keywords are
also named, making editor queries stable and case-insensitive.

Expressions use a deliberately shallow concrete-syntax tree: an `expression`
contains an operand followed by named operation tails. This keeps generated
parser size and state count practical while preserving operators and operands
for highlighting, navigation, and incremental reparsing. It is not intended as
an evaluator AST.

## Tracking DuckDB

[`upstream/coverage.json`](upstream/coverage.json) maps DuckDB's autocomplete
statement inventory, autocomplete grammar files, and legacy parser statement
files to this grammar. Check a matching DuckDB source checkout with:

```sh
npm run check:upstream -- /path/to/duckdb
```

When changing the baseline, update that manifest, add corpus fixtures for new
syntax, regenerate the parser, and commit all generated changes.

## License

MIT
