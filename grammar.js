/**
 * @file DuckDB 1.5.4 grammar for Tree-sitter
 * @license MIT
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const PREC = {
  LAMBDA: 1,
  OR: 2,
  AND: 3,
  NOT: 4,
  COMPARE: 5,
  OTHER: 6,
  BITWISE: 7,
  CONCAT: 8,
  ADD: 9,
  MULTIPLY: 10,
  EXPONENT: 11,
  UNARY: 12,
  POSTFIX: 13,
  CALL: 14,
};

const commaSep1 = rule => seq(rule, repeat(seq(',', rule)), optional(','));
const commaSep = rule => optional(commaSep1(rule));
const parens = rule => seq('(', rule, ')');

// DuckDB keywords are case-insensitive. Distinct named tokens keep them visible
// to editor queries, while contextual lexing permits non-reserved keywords as
// identifiers where the grammar expects a name.
const KEYWORDS = `
  action add all alter always analyze and anti array as asc asof attach begin
  bernoulli between bigint bit bitstring blob bool boolean bpchar by bytea cache
  call cascade case cast centuries century chain char character check checkpoint
  collate column comment commit committed conflict constraint copy create cross
  cube current cycle data database databases date datetime day days deallocate dec
  decade decades decimal default deferrable delete desc describe detach distinct do
  double drop else end enum escape except exclude execute exists explain export
  extensions false filter first float following for force foreign freeze from full
  generated geometry glob global group grouping groups having hour hours hugeint if
  ignore ilike import in include increment index inner insert install int integer
  intersect interval into is isolation join json key last left level like limit load
  local long macro map match matched materialized maxvalue merge microsecond
  microseconds millennia millennium millisecond milliseconds minute minutes minvalue
  month months name natural no none not nothing null nulls numeric offset on only or
  order others outer over owned partial partition percent persistent pivot
  pivot_wider positional pragma preceding prepare primary qualify quarter quarters
  range read real recursive references release rename repeatable replace reservoir
  reset respect restrict returning right rollback rollup row rows sample savepoint
  schema second seconds secret seed select semi sequence serializable session set
  sets short show signed similar simple smallint source start stored struct summarize
  system table tables target temp temporary text then ties time timestamp timestamptz
  timetz tinyint to transaction true truncate try_cast type ubigint uhugeint uinteger
  unbounded uncommitted union unique unknown unpivot update use using usmallint
  utinyint uuid vacuum values varchar variable variant varint varying view virtual
  week weeks when where window with within without work write year years zone
`.trim().split(/\s+/).sort((left, right) => right.length - left.length || left.localeCompare(right));

const keywordRules = Object.fromEntries(KEYWORDS.map(word => [
  `keyword_${word}`,
  _ => token(new RegExp(
    word.split('').map(char => `[${char.toLowerCase()}${char.toUpperCase()}]`).join(''),
  )),
]));

const ifNotExists = $ => seq($.keyword_if, $.keyword_not, $.keyword_exists);
const ifExists = $ => seq($.keyword_if, $.keyword_exists);
const qualifiedName = $ => prec.right(seq($._name, repeat(seq('.', $._name))));

export default grammar({
  name: 'duckdbsql',

  word: $ => $.identifier,

  extras: $ => [
    /[\s\uFEFF\u2060\u200B]/,
    $.comment,
    $.jinja_statement,
    $.jinja_comment,
    $.jinja_raw_block,
  ],

  externals: $ => [
    $.block_comment,
    $.dollar_quoted_string,
    $.jinja_statement,
    $.jinja_comment,
    $.jinja_raw_block,
    $._python_expression,
    $._python_string_expression,
    $._jinja_expression_content,
    $._template_identifier_prefix,
  ],

  supertypes: $ => [
    $.statement,
    $.literal,
  ],

  rules: {
    source_file: $ => seq(
      repeat(seq(optional($.statement), ';')),
      optional($.statement),
    ),

    ...keywordRules,

    statement: $ => choice(
      $.select_statement,
      $.parenthesized_query,
      $.insert_statement,
      $.update_statement,
      $.delete_statement,
      $.merge_statement,
      $.create_statement,
      $.alter_statement,
      $.drop_statement,
      $.truncate_statement,
      $.copy_statement,
      $.attach_statement,
      $.detach_statement,
      $.use_statement,
      $.call_statement,
      $.pragma_statement,
      $.set_statement,
      $.reset_statement,
      $.show_statement,
      $.describe_statement,
      $.summarize_statement,
      $.explain_statement,
      $.analyze_statement,
      $.vacuum_statement,
      $.checkpoint_statement,
      $.prepare_statement,
      $.execute_statement,
      $.deallocate_statement,
      $.transaction_statement,
      $.comment_statement,
      $.export_statement,
      $.import_statement,
      $.load_statement,
      $.install_statement,
      $.update_extensions_statement,
    ),

    // Queries -----------------------------------------------------------------
    select_statement: $ => seq(
      optional($.with_clause),
      $.query_expression,
    ),

    query_expression: $ => prec.left(seq(
      choice(
        $.select_query,
        $.from_first_query,
        $.values_clause,
        $.pivot_query,
      ),
      repeat($.set_operation),
      optional($.order_by_clause),
      optional($.limit_clause),
      optional($.offset_clause),
      optional($.sample_clause),
    )),

    with_clause: $ => seq(
      $.keyword_with,
      optional($.keyword_recursive),
      commaSep1($.common_table_expression),
    ),

    common_table_expression: $ => seq(
      field('name', $._name),
      optional($.column_name_list),
      $.keyword_as,
      optional(choice($.keyword_materialized, seq($.keyword_not, $.keyword_materialized))),
      parens($.select_statement),
    ),

    select_query: $ => seq(
      $.keyword_select,
      optional($.select_modifier),
      field('columns', $.select_list),
      optional($.from_clause),
      optional($.where_clause),
      optional($.group_by_clause),
      optional($.having_clause),
      optional($.window_clause),
      optional($.qualify_clause),
    ),

    from_first_query: $ => seq(
      $.from_clause,
      optional($.select_query_tail),
    ),

    select_query_tail: $ => repeat1(choice(
      $.where_clause,
      $.group_by_clause,
      $.having_clause,
      $.window_clause,
      $.qualify_clause,
      seq($.keyword_select, optional($.select_modifier), $.select_list),
    )),

    select_modifier: $ => choice(
      $.keyword_all,
      seq($.keyword_distinct, optional(seq($.keyword_on, parens(commaSep1($.expression))))),
    ),

    select_list: $ => commaSep1($.select_item),

    select_item: $ => prec.right(seq(
      field('value', $.expression),
      optional($.alias_clause),
    )),

    alias_clause: $ => prec.right(choice(
      seq(
        $.keyword_as,
        field('alias', choice($._name, $.string_literal)),
        optional($.column_name_list),
      ),
      seq(
        field('alias', choice($.identifier, $.string_literal)),
        optional($.column_name_list),
      ),
    )),

    from_clause: $ => seq($.keyword_from, commaSep1($.table_reference)),

    table_reference: $ => prec.left(seq(
      choice(
        $.table_name,
        $.table_function,
        $.subquery_table,
        $.values_table,
        $.pivoted_table,
      ),
      optional($.table_alias),
      optional($.table_sample),
      repeat($.join_clause),
    )),

    table_name: $ => field('name', $.qualified_name),
    table_function: $ => field('function', $.function_call),
    subquery_table: $ => $.parenthesized_query,
    values_table: $ => parens($.values_clause),

    table_alias: $ => choice(
      seq($.keyword_as, field('alias', $._name), optional($.column_name_list)),
      seq(field('alias', $.identifier), optional($.column_name_list)),
    ),

    join_clause: $ => prec.right(seq(
      optional(choice(
        $.keyword_inner,
        $.keyword_left,
        $.keyword_right,
        $.keyword_full,
        $.keyword_outer,
        $.keyword_cross,
        $.keyword_natural,
        $.keyword_semi,
        $.keyword_anti,
        $.keyword_asof,
        $.keyword_positional,
        seq($.keyword_left, $.keyword_outer),
        seq($.keyword_right, $.keyword_outer),
        seq($.keyword_full, $.keyword_outer),
        seq($.keyword_asof, choice($.keyword_left, $.keyword_right, $.keyword_inner, $.keyword_full)),
      )),
      $.keyword_join,
      field('right', choice($.table_name, $.table_function, $.subquery_table, $.values_table)),
      optional($.table_alias),
      optional(choice(
        seq($.keyword_on, field('condition', $.expression)),
        seq($.keyword_using, $.column_name_list),
      )),
    )),

    where_clause: $ => seq($.keyword_where, field('condition', $.expression)),
    having_clause: $ => seq($.keyword_having, field('condition', $.expression)),
    qualify_clause: $ => seq($.keyword_qualify, field('condition', $.expression)),

    group_by_clause: $ => seq(
      $.keyword_group, $.keyword_by,
      choice(
        $.keyword_all,
        commaSep1(choice(
          $.expression,
          $.grouping_sets,
          $.cube_expression,
          $.rollup_expression,
        )),
      ),
    ),

    grouping_sets: $ => seq(
      $.keyword_grouping, $.keyword_sets,
      parens(commaSep(choice($.expression, $.empty_grouping_set))),
    ),
    empty_grouping_set: $ => seq('(', ')'),
    cube_expression: $ => seq($.keyword_cube, parens(commaSep1($.expression))),
    rollup_expression: $ => seq($.keyword_rollup, parens(commaSep1($.expression))),

    window_clause: $ => seq($.keyword_window, commaSep1($.named_window)),
    named_window: $ => seq(field('name', $.identifier), $.keyword_as, $.window_specification),

    order_by_clause: $ => seq($.keyword_order, $.keyword_by, commaSep1($.order_expression)),
    order_expression: $ => seq(
      $.expression,
      optional(choice($.keyword_asc, $.keyword_desc)),
      optional(seq($.keyword_nulls, choice($.keyword_first, $.keyword_last))),
    ),

    limit_clause: $ => seq(
      $.keyword_limit,
      choice($.expression, $.keyword_all),
      optional($.keyword_percent),
    ),
    offset_clause: $ => seq($.keyword_offset, $.expression, optional(choice($.keyword_row, $.keyword_rows))),
    sample_clause: $ => seq(
      choice($.keyword_sample, seq($.keyword_using, $.keyword_sample)),
      optional(choice($.keyword_bernoulli, $.keyword_reservoir, $.keyword_system)),
      $.expression,
      optional($.keyword_percent),
      optional(seq($.keyword_rows)),
      optional(seq(choice($.keyword_repeatable, $.keyword_seed), parens($.expression))),
    ),
    table_sample: $ => $.sample_clause,

    set_operation: $ => seq(
      field('operator', choice($.keyword_union, $.keyword_intersect, $.keyword_except)),
      optional(choice($.keyword_all, $.keyword_distinct, seq($.keyword_by, $.keyword_name))),
      field('right', choice($.select_query, $.from_first_query, $.values_clause, $.parenthesized_query)),
    ),

    values_clause: $ => seq($.keyword_values, commaSep1($.values_row)),

    pivot_query: $ => prec.right(seq(
      optional($.keyword_pivot_wider),
      $.keyword_pivot,
      field('source', choice($.table_name, $.subquery_table)),
      optional($.pivot_on_clause),
      optional($.pivot_using_clause),
      optional($.pivot_group_clause),
    )),
    pivot_on_clause: $ => prec.right(2, seq(
      $.keyword_on,
      commaSep1($.expression),
      optional(seq($.keyword_in, choice($.row_expression, $.parenthesized_expression))),
    )),
    pivot_using_clause: $ => seq($.keyword_using, commaSep1($.select_item)),
    pivot_group_clause: $ => seq($.keyword_group, $.keyword_by, commaSep1($.expression)),
    pivoted_table: $ => seq(
      field('source', choice($.table_name, $.subquery_table)),
      choice($.pivot_clause, $.unpivot_clause),
    ),
    pivot_clause: $ => parens(seq(
      $.keyword_pivot,
      parens($.expression),
      $.keyword_for, $.expression,
      $.keyword_in, choice($.row_expression, $.parenthesized_expression),
    )),
    unpivot_clause: $ => parens(seq(
      $.keyword_unpivot, optional(seq(choice($.keyword_include, $.keyword_exclude), $.keyword_nulls)),
      parens(commaSep1($.identifier)),
      $.keyword_for, $.identifier,
      $.keyword_in, parens(commaSep1($.expression)),
    )),

    // Expressions -------------------------------------------------------------
    expression: $ => prec.left(seq(
      repeat($.unary_operator),
      $._operand,
      repeat(choice(
        $.binary_operation,
        $.between_operation,
        $.in_operation,
        $.like_operation,
        $.is_operation,
      )),
    )),
    _operand: $ => prec.left(seq(
      $._primary_expression,
      repeat(choice(
        seq('::', $.type),
        seq('[', optional($.expression), optional(seq(':', optional($.expression), optional(seq(':', $.expression)))), ']'),
        seq($.keyword_collate, $.qualified_name),
      )),
    )),
    _primary_expression: $ => choice(
      $.literal,
      $.python_interpolation,
      $.jinja_expression,
      $.column_reference,
      $.star_expression,
      $.function_call,
      $.parenthesized_expression,
      $.row_expression,
      $.list_expression,
      $.struct_expression,
      $.map_expression,
      $.case_expression,
      $.cast_expression,
      $.interval_expression,
      $.parenthesized_query,
      $.exists_expression,
      $.parameter,
      $.default_expression,
      $.positional_reference,
      $.list_comprehension,
    ),
    unary_operator: $ => choice('+', '-', '~', $.keyword_not),
    binary_operation: $ => prec.left(seq(
      field('operator', choice(
        $.keyword_or, $.keyword_and,
        '=', '==', '!=', '<>', '<', '<=', '>', '>=',
        '&', '|', '#', '<<', '>>', '||', '->', '->>',
        '+', '-', '*', '/', '//', '%', '**', $.custom_operator,
      )),
      repeat($.unary_operator),
      field('right', $._operand),
    )),
    custom_operator: $ => token(choice(
      '#>', '#>>', '!~', '~*', '!~*', '<<=', '>>=', '##', '<->', '@>', '<@',
      '&<', '&>', '|>>', '<<|', '&<|', '|&>', '<^', '^>', '?#', '?-', '?|',
      '?-|', '?||', '@@', '@@@', '@?', '#-', '?&', '-|-', '^@',
    )),
    between_operation: $ => prec.left(seq(
      optional($.keyword_not),
      $.keyword_between,
      field('lower', $._operand),
      $.keyword_and,
      field('upper', $._operand),
    )),
    in_operation: $ => prec.left(seq(
      optional($.keyword_not),
      $.keyword_in,
      field('set', choice(
        $.row_expression,
        $.parenthesized_expression,
        $.parenthesized_query,
        $.column_reference,
        $.function_call,
        $.list_expression,
        $.parameter,
      )),
    )),
    like_operation: $ => prec.right(seq(
      optional($.keyword_not),
      field('operator', choice(
        $.keyword_like,
        $.keyword_ilike,
        $.keyword_glob,
        seq($.keyword_similar, $.keyword_to),
        '~~', '~~*', '~~~', '!~~', '!~~*', '!~',
      )),
      field('pattern', $._operand),
      optional(seq($.keyword_escape, $._operand)),
    )),
    is_operation: $ => prec.left(seq(
      $.keyword_is,
      optional($.keyword_not),
      choice(
        $.null_literal,
        $.boolean_literal,
        $.keyword_unknown,
        seq($.keyword_distinct, $.keyword_from, $._operand),
      ),
    )),

    literal: $ => choice(
      $.number_literal,
      $.string_literal,
      $.dollar_quoted_string,
      $.bit_string_literal,
      $.hex_string_literal,
      $.boolean_literal,
      $.null_literal,
    ),

    number_literal: $ => token(choice(
      /0[xX][0-9a-fA-F_]+/,
      /0[bB][01_]+/,
      /([0-9][0-9_]*)?\.[0-9][0-9_]*([eE][+-]?[0-9][0-9_]*)?/,
      /[0-9][0-9_]*\.?([eE][+-]?[0-9][0-9_]*)/,
      /[0-9][0-9_]*/,
    )),
    string_literal: $ => choice(
      token(choice(
        /'([^'{]|'')*'/,
        /[eE]'([^'\\{]|\\.|'')*'/,
      )),
      seq(
        "'",
        repeat1(choice(
          alias(token.immediate(/([^'{]|'')+/), $.string_content),
          $.python_interpolation_in_string,
          $.jinja_expression,
          alias('{', $.string_content),
        )),
        "'",
      ),
      seq(
        field('prefix', alias(/[eE]/, $.string_prefix)),
        "'",
        repeat1(choice(
          alias(token.immediate(/([^'\\{]|\\.|'')+/), $.string_content),
          $.python_interpolation_in_string,
          $.jinja_expression,
          alias('{', $.string_content),
        )),
        "'",
      ),
    ),
    bit_string_literal: $ => token(/[bB]'[01]*'/),
    hex_string_literal: $ => token(/[xX]'[0-9a-fA-F]*'/),
    boolean_literal: $ => choice($.keyword_true, $.keyword_false),
    null_literal: $ => $.keyword_null,

    identifier: _ => token(choice(
      /[A-Za-z_\u0080-\uFFFF][A-Za-z0-9_$\u0080-\uFFFF]*/,
      /"([^"\n{]|"")*"/,
    )),
    _name: $ => choice($.identifier, $.templated_identifier),
    templated_identifier: $ => prec.right(10, choice(
      $.python_interpolation,
      $.jinja_expression,
      seq(
        alias($._template_identifier_prefix, $.identifier_content),
        repeat1(choice(
          $.python_interpolation,
          $.jinja_expression,
          alias(token.immediate(/[A-Za-z0-9_$\u0080-\uFFFF]+/), $.identifier_content),
        )),
      ),
      seq(
        '"',
        repeat1(choice(
          alias(token.immediate(/([^"{]|"")+/), $.identifier_content),
          $.python_interpolation_in_string,
          $.jinja_expression,
          alias('{', $.identifier_content),
        )),
        '"',
      ),
    )),
    qualified_name: $ => qualifiedName($),
    column_reference: $ => $.qualified_name,

    star_expression: $ => prec.right(seq(
      optional(seq($.qualified_name, '.')),
      '*',
      optional($.exclude_clause),
      optional($.replace_clause),
      optional($.rename_clause),
    )),
    exclude_clause: $ => prec.right(2, seq(
      $.keyword_exclude,
      choice($.qualified_name, $.row_expression, $.parenthesized_expression),
    )),
    replace_clause: $ => seq(
      $.keyword_replace,
      choice($.replace_entry, parens(commaSep1($.replace_entry))),
    ),
    replace_entry: $ => seq(
      choice(
        $.column_reference,
        $.function_call,
        $.literal,
        $.case_expression,
        $.cast_expression,
        $.parenthesized_expression,
        $.list_expression,
        $.struct_expression,
      ),
      $.keyword_as,
      $.column_reference,
    ),
    rename_clause: $ => seq(
      $.keyword_rename,
      choice($.rename_entry, parens(commaSep1($.rename_entry))),
    ),
    rename_entry: $ => seq($.identifier, $.keyword_as, $.identifier),

    function_call: $ => prec(PREC.CALL, seq(
      field('function', $.qualified_name),
      parens(seq(
        optional(choice($.keyword_distinct, $.keyword_all)),
        commaSep($.function_argument),
        optional($.order_by_clause),
        optional(seq(choice($.keyword_ignore, $.keyword_respect), $.keyword_nulls)),
      )),
      repeat(choice($.within_group_clause, $.filter_clause, $.over_clause)),
    )),
    function_argument: $ => choice(
      $.expression,
      seq(field('name', $.identifier), choice(':=', '=>'), field('value', $.expression)),
    ),
    within_group_clause: $ => seq($.keyword_within, $.keyword_group, parens($.order_by_clause)),
    filter_clause: $ => seq($.keyword_filter, parens(seq(optional($.keyword_where), $.expression))),
    over_clause: $ => seq($.keyword_over, choice($.identifier, $.window_specification)),
    window_specification: $ => parens(seq(
      optional(field('base', $.identifier)),
      repeat(choice(
        seq($.keyword_partition, $.keyword_by, commaSep1($.expression)),
        $.order_by_clause,
        $.frame_clause,
      )),
    )),
    frame_clause: $ => seq(
      choice($.keyword_rows, $.keyword_range, $.keyword_groups),
      choice($.frame_bound, seq($.keyword_between, $.frame_bound, $.keyword_and, $.frame_bound)),
      optional(seq($.keyword_exclude, choice(
        seq($.keyword_current, $.keyword_row),
        $.keyword_group, $.keyword_ties, seq($.keyword_no, $.keyword_others),
      ))),
    ),
    frame_bound: $ => choice(
      seq($.keyword_unbounded, choice($.keyword_preceding, $.keyword_following)),
      seq($.keyword_current, $.keyword_row),
      seq(choice($.number_literal, $.parameter, $.column_reference), choice($.keyword_preceding, $.keyword_following)),
    ),

    parenthesized_expression: $ => parens($.expression),
    row_expression: $ => parens(seq($.expression, ',', commaSep($.expression))),
    values_row: $ => parens(commaSep1($.expression)),
    list_expression: $ => seq(optional($.keyword_array), '[', commaSep($.expression), ']'),
    struct_expression: $ => seq('{', commaSep($.struct_field), '}'),
    struct_field: $ => seq($.string_literal, ':', $.expression),
    map_expression: $ => seq($.keyword_map, choice(
      $.struct_expression,
      parens(seq($.list_expression, optional(seq(',', $.list_expression)))),
    )),

    case_expression: $ => seq(
      $.keyword_case, optional($.expression), repeat1($.when_clause),
      optional(seq($.keyword_else, $.expression)), $.keyword_end,
    ),
    when_clause: $ => seq($.keyword_when, $.expression, $.keyword_then, $.expression),
    cast_expression: $ => seq(
      choice($.keyword_cast, $.keyword_try_cast),
      parens(seq($.expression, $.keyword_as, $.type)),
    ),
    interval_expression: $ => seq(
      $.keyword_interval,
      choice($.string_literal, $.number_literal, $.parenthesized_expression),
      optional($.interval_unit),
    ),
    interval_unit: $ => choice(
      $.keyword_year, $.keyword_years, $.keyword_month, $.keyword_months, $.keyword_day, $.keyword_days,
      $.keyword_hour, $.keyword_hours, $.keyword_minute, $.keyword_minutes, $.keyword_second, $.keyword_seconds,
      $.keyword_millisecond, $.keyword_milliseconds, $.keyword_microsecond, $.keyword_microseconds,
      $.keyword_week, $.keyword_weeks, $.keyword_quarter, $.keyword_quarters, $.keyword_decade, $.keyword_decades,
      $.keyword_century, $.keyword_centuries, $.keyword_millennium, $.keyword_millennia,
    ),
    parenthesized_query: $ => parens($.select_statement),
    exists_expression: $ => prec(PREC.NOT, seq($.keyword_exists, $.parenthesized_query)),
    parameter: $ => token(choice(/\?[0-9]*/, /\$[0-9]+/, /\$[A-Za-z_][A-Za-z0-9_]*/)),
    default_expression: $ => $.keyword_default,
    positional_reference: $ => seq('#', $.number_literal),

    list_comprehension: $ => seq(
      '[', $.expression, $.keyword_for, commaSep1($.identifier), $.keyword_in, $.expression,
      optional(seq($.keyword_if, $.expression)), ']'
    ),

    // Types -------------------------------------------------------------------
    type: $ => prec.right(seq(
      choice(
        $.simple_type,
        $.decimal_type,
        $.character_type,
        $.time_type,
        $.interval_type,
        $.struct_type,
        $.row_type,
        $.map_type,
        $.union_type,
        $.enum_type,
        $.qualified_type,
      ),
      repeat(choice(seq('[', optional($.number_literal), ']'), $.keyword_array)),
    )),
    simple_type: $ => choice(
      $.keyword_boolean, $.keyword_bool, $.keyword_tinyint, $.keyword_smallint, $.keyword_short, $.keyword_integer, $.keyword_int,
      $.keyword_signed, $.keyword_bigint, $.keyword_long, $.keyword_hugeint, $.keyword_uhugeint, $.keyword_utinyint, $.keyword_usmallint,
      $.keyword_uinteger, $.keyword_ubigint, $.keyword_float, $.keyword_real, $.keyword_double, $.keyword_date, $.keyword_blob, $.keyword_bytea,
      $.keyword_uuid, $.keyword_json, $.keyword_bit, $.keyword_bitstring, $.keyword_varint, $.keyword_variant, $.keyword_geometry, $.keyword_null,
    ),
    decimal_type: $ => prec.right(seq(
      choice($.keyword_decimal, $.keyword_dec, $.keyword_numeric),
      optional(parens(seq($.number_literal, optional(seq(',', $.number_literal))))),
    )),
    character_type: $ => prec.right(seq(
      choice($.keyword_varchar, $.keyword_char, $.keyword_bpchar, $.keyword_text, seq($.keyword_character, optional($.keyword_varying))),
      optional(parens($.number_literal)),
    )),
    time_type: $ => prec.right(seq(
      choice($.keyword_time, $.keyword_timestamp, $.keyword_datetime, $.keyword_timestamptz, $.keyword_timetz),
      optional(parens($.number_literal)),
      optional(seq(choice($.keyword_with, $.keyword_without), $.keyword_time, $.keyword_zone)),
    )),
    interval_type: $ => prec.right(seq($.keyword_interval, optional(parens($.number_literal)), optional($.interval_unit))),
    struct_type: $ => seq($.keyword_struct, parens(commaSep1($.field_definition))),
    row_type: $ => seq($.keyword_row, parens(commaSep1($.field_definition))),
    map_type: $ => seq($.keyword_map, parens(seq($.type, ',', $.type))),
    union_type: $ => seq($.keyword_union, parens(commaSep1($.field_definition))),
    enum_type: $ => seq($.keyword_enum, parens(commaSep1($.string_literal))),
    qualified_type: $ => $.qualified_name,
    field_definition: $ => seq(field('name', $.identifier), field('type', $.type)),

    // Data manipulation --------------------------------------------------------
    insert_statement: $ => seq(
      optional($.with_clause),
      choice($.keyword_insert, $.keyword_replace),
      optional(seq($.keyword_or, choice($.keyword_replace, $.keyword_ignore))),
      $.keyword_into, field('table', $.qualified_name),
      optional(seq($.keyword_by, $.keyword_name)),
      optional($.column_name_list),
      choice($.select_statement, $.default_values),
      optional($.conflict_clause),
      optional($.returning_clause),
    ),
    default_values: $ => seq($.keyword_default, $.keyword_values),
    conflict_clause: $ => seq(
      $.keyword_on, $.keyword_conflict,
      optional(choice($.column_name_list, seq($.keyword_on, $.keyword_constraint, $.identifier))),
      optional(seq($.keyword_where, $.expression)),
      $.keyword_do, choice(
        $.keyword_nothing,
        seq($.keyword_update, $.keyword_set, commaSep1($.assignment), optional($.where_clause)),
      ),
    ),
    returning_clause: $ => seq($.keyword_returning, $.select_list),

    update_statement: $ => seq(
      optional($.with_clause), $.keyword_update, field('table', $.qualified_name), optional($.table_alias),
      $.keyword_set, commaSep1($.assignment), optional($.from_clause), optional($.where_clause), optional($.returning_clause),
    ),
    assignment: $ => seq(
      choice($.column_reference, $.column_name_list), '=',
      $.expression,
    ),

    delete_statement: $ => seq(
      optional($.with_clause), $.keyword_delete, $.keyword_from, field('table', $.qualified_name), optional($.table_alias),
      optional(seq($.keyword_using, commaSep1($.table_reference))), optional($.where_clause), optional($.returning_clause),
    ),

    merge_statement: $ => seq(
      optional($.with_clause), $.keyword_merge, $.keyword_into, field('table', $.qualified_name), optional($.table_alias),
      $.keyword_using, field('source', $.table_reference), $.keyword_on, field('condition', $.expression),
      repeat1($.merge_when_clause), optional($.returning_clause),
    ),
    merge_when_clause: $ => seq(
      $.keyword_when, optional($.keyword_not), $.keyword_matched, optional(seq($.keyword_by, choice($.keyword_source, $.keyword_target))),
      optional(seq($.keyword_and, $.expression)), $.keyword_then,
      choice(
        seq($.keyword_update, $.keyword_set, choice('*', commaSep1($.assignment))),
        seq($.keyword_insert, optional($.column_name_list), choice($.keyword_default, seq($.keyword_values, $.values_row))),
        $.keyword_delete, $.keyword_do, $.keyword_nothing,
      ),
    ),

    // Schema statements --------------------------------------------------------
    create_statement: $ => seq(
      $.keyword_create, optional(seq($.keyword_or, $.keyword_replace)), optional(choice($.keyword_temporary, $.keyword_temp)),
      choice(
        $.create_table,
        $.create_view,
        $.create_schema,
        $.create_index,
        $.create_sequence,
        $.create_type,
        $.create_macro,
        $.create_secret,
      ),
    ),
    create_table: $ => seq(
      $.keyword_table, optional(ifNotExists($)), field('name', $.qualified_name),
      choice(
        seq('(', commaSep1(choice($.column_definition, $.table_constraint)), ')', optional($.table_options)),
        seq(optional($.column_name_list), $.keyword_as, $.select_statement, optional(seq($.keyword_with, choice($.keyword_no, $.keyword_data)))),
      ),
    ),
    column_definition: $ => seq(
      field('name', $.identifier), field('type', $.type), repeat($.column_constraint),
    ),
    column_constraint: $ => choice(
      seq(optional(seq($.keyword_constraint, $.identifier)), choice(
        seq($.keyword_not, $.keyword_null),
        $.keyword_null,
        seq($.keyword_primary, $.keyword_key),
        $.keyword_unique,
        seq($.keyword_check, parens($.expression)),
        seq($.keyword_default, $.expression),
        seq(optional($.keyword_generated), $.keyword_always, $.keyword_as, parens($.expression), optional(choice($.keyword_virtual, $.keyword_stored))),
        $.references_clause,
      )),
    ),
    table_constraint: $ => seq(
      optional(seq($.keyword_constraint, field('name', $.identifier))),
      choice(
        seq(choice($.keyword_unique, seq($.keyword_primary, $.keyword_key)), $.column_name_list),
        seq($.keyword_check, parens($.expression)),
        seq($.keyword_foreign, $.keyword_key, $.column_name_list, $.references_clause),
      ),
    ),
    references_clause: $ => seq(
      $.keyword_references, $.qualified_name, optional($.column_name_list),
      repeat(choice(
        seq($.keyword_match, choice($.keyword_full, $.keyword_partial, $.keyword_simple)),
        seq($.keyword_on, choice($.keyword_delete, $.keyword_update), choice(
          seq($.keyword_no, $.keyword_action), $.keyword_restrict, $.keyword_cascade, seq($.keyword_set, $.keyword_null), seq($.keyword_set, $.keyword_default),
        )),
      )),
    ),
    table_options: $ => repeat1(choice(
      seq($.keyword_partition, $.keyword_by, parens(commaSep1($.expression))),
      seq($.keyword_with, parens(commaSep1($.generic_option))),
    )),
    create_view: $ => seq($.keyword_view, optional(ifNotExists($)), field('name', $.qualified_name), optional($.column_name_list), $.keyword_as, $.select_statement),
    create_schema: $ => seq($.keyword_schema, optional(ifNotExists($)), field('name', $.identifier)),
    create_index: $ => seq(
      optional($.keyword_unique), $.keyword_index, optional(ifNotExists($)), field('name', $.identifier),
      $.keyword_on, field('table', $.qualified_name), optional(seq($.keyword_using, $.identifier)),
      parens(commaSep1($.order_expression)), optional(seq($.keyword_with, parens(commaSep1($.generic_option)))), optional($.where_clause),
    ),
    create_sequence: $ => seq($.keyword_sequence, optional(ifNotExists($)), field('name', $.qualified_name), repeat($.sequence_option)),
    sequence_option: $ => choice(
      seq(optional($.keyword_no), $.keyword_cycle),
      seq($.keyword_increment, optional($.keyword_by), $.expression),
      seq(choice($.keyword_minvalue, $.keyword_maxvalue, $.keyword_start, $.keyword_cache), optional($.keyword_with), $.expression),
      seq($.keyword_no, choice($.keyword_minvalue, $.keyword_maxvalue)),
      seq($.keyword_owned, $.keyword_by, choice($.qualified_name, $.keyword_none)),
    ),
    create_type: $ => seq(
      $.keyword_type, field('name', $.qualified_name), $.keyword_as,
      choice($.type, parens(commaSep1($.field_definition))),
    ),
    create_macro: $ => seq(
      optional($.keyword_table), $.keyword_macro, optional(ifNotExists($)), field('name', $.qualified_name),
      parens(commaSep($.macro_parameter)), $.keyword_as, optional($.keyword_table), choice($.expression, $.select_statement),
    ),
    macro_parameter: $ => seq($.identifier, optional(seq(':=', $.expression))),
    create_secret: $ => seq(
      optional($.keyword_persistent), $.keyword_secret, optional(ifNotExists($)), optional(field('name', $.identifier)),
      optional(seq($.keyword_in, $.identifier)), parens(commaSep1($.generic_option)),
    ),

    alter_statement: $ => seq(
      $.keyword_alter,
      choice(
        seq($.keyword_table, optional(ifExists($)), $.qualified_name, $.alter_table_action),
        seq($.keyword_view, optional(ifExists($)), $.qualified_name, $.alter_view_action),
        seq($.keyword_sequence, optional(ifExists($)), $.qualified_name, repeat1($.sequence_option)),
        seq($.keyword_schema, optional(ifExists($)), $.identifier, $.keyword_rename, $.keyword_to, $.identifier),
        seq($.keyword_database, $.identifier, $.keyword_rename, $.keyword_to, $.identifier),
      ),
    ),
    alter_table_action: $ => choice(
      seq($.keyword_rename, $.keyword_to, $.identifier),
      seq($.keyword_rename, optional($.keyword_column), $.identifier, $.keyword_to, $.identifier),
      seq($.keyword_add, optional($.keyword_column), optional(ifNotExists($)), $.column_definition),
      seq($.keyword_drop, optional($.keyword_column), optional(ifExists($)), $.identifier, optional(choice($.keyword_cascade, $.keyword_restrict))),
      seq($.keyword_alter, optional($.keyword_column), $.identifier, choice(
        seq($.keyword_set, $.keyword_data, $.keyword_type, $.type, optional(seq($.keyword_using, $.expression))),
        seq($.keyword_type, $.type, optional(seq($.keyword_using, $.expression))),
        seq($.keyword_set, $.keyword_default, $.expression),
        seq($.keyword_drop, $.keyword_default),
        seq($.keyword_set, $.keyword_not, $.keyword_null),
        seq($.keyword_drop, $.keyword_not, $.keyword_null),
      )),
      seq($.keyword_add, $.table_constraint),
      seq($.keyword_drop, $.keyword_constraint, optional(ifExists($)), $.identifier, optional(choice($.keyword_cascade, $.keyword_restrict))),
    ),
    alter_view_action: $ => choice(
      seq($.keyword_rename, $.keyword_to, $.identifier),
      seq($.keyword_rename, optional($.keyword_column), $.identifier, $.keyword_to, $.identifier),
    ),

    drop_statement: $ => seq(
      $.keyword_drop,
      choice(
        seq(choice($.keyword_table, $.keyword_view, $.keyword_schema, $.keyword_sequence, $.keyword_index, $.keyword_type, $.keyword_macro),
          optional(ifExists($)), commaSep1($.qualified_name), optional(choice($.keyword_cascade, $.keyword_restrict))),
        seq(optional($.keyword_persistent), $.keyword_secret, optional(ifExists($)), optional($.identifier), optional(seq($.keyword_from, $.identifier))),
      ),
    ),
    truncate_statement: $ => seq($.keyword_truncate, optional($.keyword_table), commaSep1($.qualified_name)),

    // Utility statements -------------------------------------------------------
    copy_statement: $ => seq(
      $.keyword_copy,
      field('source', choice($.qualified_name, parens($.select_statement))),
      optional($.column_name_list),
      choice($.keyword_to, $.keyword_from),
      field('target', $.expression),
      optional(seq(optional($.keyword_with), parens(commaSep($.generic_option)))),
    ),
    generic_option: $ => prec.right(1, seq(
      field('name', $.identifier),
      optional($.expression),
    )),

    attach_statement: $ => seq(
      $.keyword_attach, optional($.keyword_database), optional(ifNotExists($)), $.expression,
      optional(seq($.keyword_as, $.identifier)), optional(seq(optional($.keyword_with), parens(commaSep1($.generic_option)))),
    ),
    detach_statement: $ => seq($.keyword_detach, optional($.keyword_database), optional(ifExists($)), $.identifier),
    use_statement: $ => seq($.keyword_use, $.qualified_name),
    call_statement: $ => seq($.keyword_call, $.function_call),
    pragma_statement: $ => seq(
      $.keyword_pragma, $.identifier, optional(choice(seq('=', $.expression), parens(commaSep($.expression)))),
    ),
    set_statement: $ => seq(
      $.keyword_set, optional(choice($.keyword_local, $.keyword_session, $.keyword_global)),
      choice(
        seq($.keyword_variable, $.identifier, '=', $.expression),
        seq($.qualified_name, choice('=', $.keyword_to), $.expression),
        seq($.keyword_time, $.keyword_zone, $.expression),
      ),
    ),
    reset_statement: $ => seq($.keyword_reset, choice($.keyword_all, $.qualified_name)),
    show_statement: $ => seq($.keyword_show, choice(
      $.keyword_all, $.keyword_tables, $.keyword_databases, $.qualified_name,
      seq(optional($.keyword_full), $.keyword_tables, optional(seq($.keyword_from, $.identifier)), optional($.where_clause)),
    )),
    describe_statement: $ => seq(choice($.keyword_describe, $.keyword_desc), choice($.qualified_name, $.select_statement)),
    summarize_statement: $ => seq($.keyword_summarize, choice($.qualified_name, $.select_statement)),
    explain_statement: $ => seq(
      $.keyword_explain, optional($.keyword_analyze), optional(parens(commaSep1($.generic_option))), $.explainable_statement,
    ),
    analyze_statement: $ => seq($.keyword_analyze, optional($.qualified_name), optional($.column_name_list)),
    vacuum_statement: $ => seq($.keyword_vacuum, optional($.qualified_name), repeat(choice($.keyword_full, $.keyword_freeze, $.keyword_analyze))),
    checkpoint_statement: $ => seq(optional($.keyword_force), $.keyword_checkpoint, optional($.identifier)),

    prepare_statement: $ => seq($.keyword_prepare, field('name', $.identifier), optional($.type_list), $.keyword_as, $.explainable_statement),
    explainable_statement: $ => choice(
      $.select_statement,
      $.insert_statement,
      $.update_statement,
      $.delete_statement,
      $.merge_statement,
      $.copy_statement,
      $.create_statement,
      $.alter_statement,
      $.drop_statement,
    ),
    execute_statement: $ => seq($.keyword_execute, field('name', $.identifier), optional(parens(commaSep($.expression)))),
    deallocate_statement: $ => seq($.keyword_deallocate, optional($.keyword_prepare), choice($.keyword_all, $.identifier)),

    transaction_statement: $ => choice(
      seq(choice($.keyword_begin, $.keyword_start), optional($.keyword_transaction), repeat($.transaction_mode)),
      seq(choice($.keyword_commit, $.keyword_end), optional($.keyword_transaction), optional(choice($.keyword_work, seq($.keyword_and, optional($.keyword_no), $.keyword_chain)))),
      seq($.keyword_rollback, optional($.keyword_transaction), optional(seq($.keyword_to, optional($.keyword_savepoint), $.identifier))),
      seq($.keyword_savepoint, $.identifier),
      seq($.keyword_release, optional($.keyword_savepoint), $.identifier),
    ),
    transaction_mode: $ => choice(
      seq($.keyword_isolation, $.keyword_level, choice(seq($.keyword_read, $.keyword_committed), seq($.keyword_read, $.keyword_uncommitted), seq($.keyword_repeatable, $.keyword_read), $.keyword_serializable)),
      seq($.keyword_read, choice($.keyword_write, $.keyword_only)),
      choice($.keyword_deferrable, seq($.keyword_not, $.keyword_deferrable)),
    ),

    comment_statement: $ => seq(
      $.keyword_comment, $.keyword_on,
      choice(
        seq($.keyword_table, $.qualified_name),
        seq($.keyword_column, $.qualified_name),
        seq($.keyword_database, $.identifier),
        seq($.keyword_index, $.qualified_name),
        seq($.keyword_schema, $.identifier),
        seq($.keyword_view, $.qualified_name),
        seq($.keyword_type, $.qualified_name),
      ),
      $.keyword_is, choice($.string_literal, $.null_literal),
    ),
    export_statement: $ => seq($.keyword_export, $.keyword_database, $.string_literal, optional(seq(optional($.keyword_with), parens(commaSep1($.generic_option))))),
    import_statement: $ => seq($.keyword_import, $.keyword_database, $.string_literal),
    load_statement: $ => seq($.keyword_load, choice($.identifier, $.string_literal)),
    install_statement: $ => seq(
      optional($.keyword_force), $.keyword_install, choice($.identifier, $.string_literal),
      optional(seq($.keyword_from, choice($.identifier, $.string_literal))),
    ),
    update_extensions_statement: $ => seq($.keyword_update, $.keyword_extensions),

    column_name_list: $ => parens(commaSep1($._name)),
    type_list: $ => parens(commaSep1($.type)),

    // Embedded Python/Jinja ---------------------------------------------------
    python_interpolation: $ => seq(
      field('open', alias('{', $.template_delimiter)),
      field('content', alias($._python_expression, $.python_expression)),
      field('close', alias('}', $.template_delimiter)),
    ),
    python_interpolation_in_string: $ => seq(
      field('open', alias('{', $.template_delimiter)),
      field('content', alias($._python_string_expression, $.python_expression)),
      field('close', alias('}', $.template_delimiter)),
    ),
    jinja_expression: $ => seq(
      field('open', alias(choice('{{', '{{-', '{{+'), $.template_delimiter)),
      optional(field('content', alias($._jinja_expression_content, $.template_content))),
      field('close', alias(choice('}}', '-}}', '+}}'), $.template_delimiter)),
    ),
    comment: $ => choice($.line_comment, $.block_comment),
    line_comment: $ => token(seq('--', /[^\r\n]*/)),
  },
});
