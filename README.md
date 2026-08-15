# tree-sitter-duckdb

A Tree-sitter grammar for the core SQL dialect in DuckDB 1.5.4, designed for
editor parsing and Neovim highlighting. It models DuckDB-specific syntax such
as FROM-first queries, `PIVOT`/`UNPIVOT`, `ASOF JOIN`, `QUALIFY`, star
`EXCLUDE`/`REPLACE`/`RENAME`, nested types and literals, macros, secrets,
`MERGE`, `COPY`, and database utility statements.

The grammar is pinned to DuckDB tag `v1.5.4` at commit
`08e34c447bae34eaee3723cac61f2878b6bdf787`. Runtime syntax registered by
extensions is intentionally outside the initial scope. This initial release
ships the C parser/scanner and editor queries only; language bindings are not
included.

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

The external scanner handles nested block comments and tagged or untagged
dollar-quoted strings. SQL keywords are case-insensitive. Corpus fixtures cover
queries and expressions, DDL, DML, utility statements, lexical state, and
incomplete-input recovery.

## Neovim

Compile a shared parser that Neovim can load:

```sh
cc -shared -fPIC -Isrc src/parser.c src/scanner.c -o duckdb.so
```

Then install `queries/*.scm` as `queries/duckdb/*.scm` in a Neovim runtime
directory, register the shared object, and start Tree-sitter for the `duckdb`
filetype:

```lua
vim.filetype.add({
  extension = { duckdb = "duckdb" },
  pattern = { [".*%.duckdb%.sql"] = "duckdb" },
})

vim.treesitter.language.add("duckdb", {
  path = "/absolute/path/to/tree-sitter-duckdb/duckdb.so",
})

vim.api.nvim_create_autocmd("FileType", {
  pattern = "duckdb",
  callback = function() vim.treesitter.start(0, "duckdb") end,
})
```

For a parser-manager integration, use this repository as the parser source,
compile `src/parser.c` and `src/scanner.c`, and install `queries/*.scm` under
`queries/duckdb/` in the Neovim runtime.

With
[tree-sitter-manager.nvim](https://github.com/romus204/tree-sitter-manager.nvim),
register the canonical parser name and a clone-relative query path:

```lua
local languages = {
  -- Other parsers...
  "sql",
  "duckdb",
}

vim.filetype.add({
  extension = { duckdb = "duckdb" },
  pattern = { [".*%.duckdb%.sql"] = "duckdb" },
})

require("tree-sitter-manager").setup({
  languages = {
    duckdb = {
      install_info = {
        url = "/absolute/path/to/tree-sitter-duckdb",
        queries = "queries",
      },
    },
  },
  ensure_installed = languages,
})
```

The manager installs through a Git clone, so generated parser files must be
committed before installing from a local repository. The manager language must
remain `duckdb`, matching the exported `tree_sitter_duckdb` C symbol.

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
