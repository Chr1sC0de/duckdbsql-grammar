#include "tree_sitter/parser.h"

#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>
#include <wctype.h>

enum TokenType {
  BLOCK_COMMENT,
  DOLLAR_QUOTED_STRING,
  JINJA_STATEMENT,
  JINJA_COMMENT,
  JINJA_RAW_BLOCK,
  PYTHON_EXPRESSION,
  PYTHON_STRING_EXPRESSION,
  JINJA_EXPRESSION_CONTENT,
  TEMPLATE_IDENTIFIER_PREFIX,
};

static bool is_tag_start(int32_t character) {
  return character == '_' || iswalpha(character) || character >= 0x80;
}

static bool is_tag_continue(int32_t character) {
  return character == '_' || iswalnum(character) || character >= 0x80;
}

static bool scan_block_comment(TSLexer *lexer) {
  if (lexer->lookahead != '/') {
    return false;
  }
  lexer->advance(lexer, false);
  if (lexer->lookahead != '*') {
    return false;
  }
  lexer->advance(lexer, false);

  unsigned depth = 1;
  while (depth > 0 && !lexer->eof(lexer)) {
    if (lexer->lookahead == '/') {
      lexer->advance(lexer, false);
      if (lexer->lookahead == '*') {
        lexer->advance(lexer, false);
        depth++;
      }
    } else if (lexer->lookahead == '*') {
      lexer->advance(lexer, false);
      if (lexer->lookahead == '/') {
        lexer->advance(lexer, false);
        depth--;
      }
    } else {
      lexer->advance(lexer, false);
    }
  }

  if (depth != 0) {
    return false;
  }
  lexer->mark_end(lexer);
  lexer->result_symbol = BLOCK_COMMENT;
  return true;
}

static bool scan_dollar_quoted_string(TSLexer *lexer) {
  if (lexer->lookahead != '$') {
    return false;
  }
  lexer->advance(lexer, false);

  size_t capacity = 16;
  size_t length = 0;
  int32_t *tag = malloc(capacity * sizeof(int32_t));
  if (tag == NULL) {
    return false;
  }

  if (lexer->lookahead != '$') {
    if (!is_tag_start(lexer->lookahead)) {
      free(tag);
      return false;
    }
    while (is_tag_continue(lexer->lookahead)) {
      if (length == capacity) {
        capacity *= 2;
        int32_t *larger = realloc(tag, capacity * sizeof(int32_t));
        if (larger == NULL) {
          free(tag);
          return false;
        }
        tag = larger;
      }
      tag[length++] = lexer->lookahead;
      lexer->advance(lexer, false);
    }
    if (lexer->lookahead != '$') {
      free(tag);
      return false;
    }
  }
  lexer->advance(lexer, false);

  while (!lexer->eof(lexer)) {
    if (lexer->lookahead != '$') {
      lexer->advance(lexer, false);
      continue;
    }

    lexer->advance(lexer, false);
    size_t matched = 0;
    while (matched < length && lexer->lookahead == tag[matched]) {
      lexer->advance(lexer, false);
      matched++;
    }
    if (matched == length && lexer->lookahead == '$') {
      lexer->advance(lexer, false);
      lexer->mark_end(lexer);
      lexer->result_symbol = DOLLAR_QUOTED_STRING;
      free(tag);
      return true;
    }
  }

  free(tag);
  return false;
}

static void scan_quoted_region(TSLexer *lexer) {
  const int32_t quote = lexer->lookahead;
  lexer->advance(lexer, false);

  bool triple = false;
  if (lexer->lookahead == quote) {
    lexer->advance(lexer, false);
    if (lexer->lookahead == quote) {
      triple = true;
      lexer->advance(lexer, false);
    } else {
      return;
    }
  }

  unsigned closing_quotes = 0;
  while (!lexer->eof(lexer)) {
    if (lexer->lookahead == '\\') {
      lexer->advance(lexer, false);
      if (!lexer->eof(lexer)) {
        lexer->advance(lexer, false);
      }
      closing_quotes = 0;
    } else if (lexer->lookahead == quote) {
      lexer->advance(lexer, false);
      if (!triple) {
        return;
      }
      closing_quotes++;
      if (closing_quotes == 3) {
        return;
      }
    } else {
      lexer->advance(lexer, false);
      closing_quotes = 0;
    }
  }
}

static bool starts_duckdb_struct(TSLexer *lexer) {
  while (iswspace(lexer->lookahead)) {
    lexer->advance(lexer, false);
  }
  if (lexer->lookahead != '\'') {
    return false;
  }

  lexer->advance(lexer, false);
  while (!lexer->eof(lexer)) {
    if (lexer->lookahead != '\'') {
      lexer->advance(lexer, false);
      continue;
    }
    lexer->advance(lexer, false);
    if (lexer->lookahead == '\'') {
      lexer->advance(lexer, false);
      continue;
    }
    break;
  }
  while (iswspace(lexer->lookahead)) {
    lexer->advance(lexer, false);
  }
  return lexer->lookahead == ':';
}

static bool scan_python_expression(TSLexer *lexer, bool prefer_struct) {
  bool consumed = false;
  bool possible_struct = false;
  if (prefer_struct) {
    possible_struct = starts_duckdb_struct(lexer);
    consumed = true;
  }
  unsigned nested_braces = 0;
  while (!lexer->eof(lexer)) {
    if (lexer->lookahead == '\'' || lexer->lookahead == '"') {
      consumed = true;
      scan_quoted_region(lexer);
    } else if (lexer->lookahead == '#') {
      consumed = true;
      while (!lexer->eof(lexer) && lexer->lookahead != '\n' &&
             lexer->lookahead != '\r') {
        lexer->advance(lexer, false);
      }
    } else if (lexer->lookahead == '{') {
      consumed = true;
      nested_braces++;
      lexer->advance(lexer, false);
    } else if (lexer->lookahead == '}') {
      if (nested_braces == 0) {
        if (!consumed) {
          return false;
        }
        if (possible_struct) {
          return false;
        }
        lexer->mark_end(lexer);
        return true;
      }
      consumed = true;
      nested_braces--;
      lexer->advance(lexer, false);
    } else {
      consumed = true;
      lexer->advance(lexer, false);
    }
  }
  return false;
}

static bool scan_jinja_content(TSLexer *lexer, int32_t first_close,
                               int32_t second_close, bool honor_quotes) {
  while (!lexer->eof(lexer)) {
    if (honor_quotes &&
        (lexer->lookahead == '\'' || lexer->lookahead == '"')) {
      scan_quoted_region(lexer);
      continue;
    }

    if (lexer->lookahead == '-' || lexer->lookahead == '+') {
      lexer->mark_end(lexer);
      lexer->advance(lexer, false);
      if (lexer->lookahead == first_close) {
        lexer->advance(lexer, false);
        if (lexer->lookahead == second_close) {
          return true;
        }
      }
      continue;
    }

    if (lexer->lookahead == first_close) {
      lexer->mark_end(lexer);
      lexer->advance(lexer, false);
      if (lexer->lookahead == second_close) {
        return true;
      }
      continue;
    }
    lexer->advance(lexer, false);
  }
  return false;
}

static bool scan_template_identifier_prefix(TSLexer *lexer) {
  if (!is_tag_start(lexer->lookahead)) {
    return false;
  }
  do {
    lexer->advance(lexer, false);
  } while (is_tag_continue(lexer->lookahead) || lexer->lookahead == '$');
  if (lexer->lookahead != '{') {
    return false;
  }
  lexer->mark_end(lexer);
  lexer->result_symbol = TEMPLATE_IDENTIFIER_PREFIX;
  return true;
}

static bool scan_raw_end(TSLexer *lexer) {
  if (lexer->lookahead != '{') {
    return false;
  }
  lexer->advance(lexer, false);
  if (lexer->lookahead != '%') {
    return false;
  }
  lexer->advance(lexer, false);
  if (lexer->lookahead == '-' || lexer->lookahead == '+') {
    lexer->advance(lexer, false);
  }
  while (iswspace(lexer->lookahead)) {
    lexer->advance(lexer, false);
  }
  const char *keyword = "endraw";
  for (const char *character = keyword; *character != '\0'; character++) {
    if (lexer->lookahead != *character) {
      return false;
    }
    lexer->advance(lexer, false);
  }
  while (iswspace(lexer->lookahead)) {
    lexer->advance(lexer, false);
  }
  if (lexer->lookahead == '-' || lexer->lookahead == '+') {
    lexer->advance(lexer, false);
  }
  if (lexer->lookahead != '%') {
    return false;
  }
  lexer->advance(lexer, false);
  return lexer->lookahead == '}';
}

static bool scan_jinja_tag(TSLexer *lexer, int32_t opener,
                           int32_t first_close) {
  if (lexer->lookahead != opener) {
    return false;
  }
  lexer->advance(lexer, false);

  while (!lexer->eof(lexer)) {
    if (opener == '%' &&
        (lexer->lookahead == '\'' || lexer->lookahead == '"')) {
      scan_quoted_region(lexer);
      continue;
    }
    if (lexer->lookahead == '-' || lexer->lookahead == '+') {
      lexer->advance(lexer, false);
      if (lexer->lookahead == first_close) {
        lexer->advance(lexer, false);
        if (lexer->lookahead == '}') {
          lexer->advance(lexer, false);
          lexer->mark_end(lexer);
          return true;
        }
      }
      continue;
    }
    if (lexer->lookahead == first_close) {
      lexer->advance(lexer, false);
      if (lexer->lookahead == '}') {
        lexer->advance(lexer, false);
        lexer->mark_end(lexer);
        return true;
      }
      continue;
    }
    lexer->advance(lexer, false);
  }
  return false;
}

static int scan_jinja_percent_token(TSLexer *lexer, bool allow_raw) {
  if (lexer->lookahead != '%') {
    return 0;
  }
  lexer->advance(lexer, false);
  if (lexer->lookahead == '-' || lexer->lookahead == '+') {
    lexer->advance(lexer, false);
  }
  while (iswspace(lexer->lookahead)) {
    lexer->advance(lexer, false);
  }

  bool is_raw = true;
  const char *keyword = "raw";
  for (const char *character = keyword; *character != '\0'; character++) {
    if (lexer->lookahead != *character) {
      is_raw = false;
      break;
    }
    lexer->advance(lexer, false);
  }
  if (is_raw && !iswspace(lexer->lookahead) && lexer->lookahead != '-' &&
      lexer->lookahead != '+' && lexer->lookahead != '%') {
    is_raw = false;
  }

  if (is_raw && allow_raw) {
    while (iswspace(lexer->lookahead)) {
      lexer->advance(lexer, false);
    }
    if (lexer->lookahead == '-' || lexer->lookahead == '+') {
      lexer->advance(lexer, false);
    }
    if (lexer->lookahead != '%') {
      return 0;
    }
    lexer->advance(lexer, false);
    if (lexer->lookahead != '}') {
      return 0;
    }
    lexer->advance(lexer, false);
    while (!lexer->eof(lexer)) {
      if (lexer->lookahead == '{') {
        if (scan_raw_end(lexer)) {
          lexer->advance(lexer, false);
          lexer->mark_end(lexer);
          return 2;
        }
        continue;
      }
      lexer->advance(lexer, false);
    }
    return 0;
  }

  while (!lexer->eof(lexer)) {
    if (lexer->lookahead == '\'' || lexer->lookahead == '"') {
      scan_quoted_region(lexer);
      continue;
    }
    if (lexer->lookahead == '-' || lexer->lookahead == '+') {
      lexer->advance(lexer, false);
      if (lexer->lookahead == '%') {
        lexer->advance(lexer, false);
        if (lexer->lookahead == '}') {
          lexer->advance(lexer, false);
          lexer->mark_end(lexer);
          return 1;
        }
      }
      continue;
    }
    if (lexer->lookahead == '%') {
      lexer->advance(lexer, false);
      if (lexer->lookahead == '}') {
        lexer->advance(lexer, false);
        lexer->mark_end(lexer);
        return 1;
      }
      continue;
    }
    lexer->advance(lexer, false);
  }
  return 0;
}

void *tree_sitter_duckdbsql_external_scanner_create(void) { return NULL; }

void tree_sitter_duckdbsql_external_scanner_destroy(void *payload) {
  (void)payload;
}

unsigned tree_sitter_duckdbsql_external_scanner_serialize(void *payload,
                                                       char *buffer) {
  (void)payload;
  (void)buffer;
  return 0;
}

void tree_sitter_duckdbsql_external_scanner_deserialize(void *payload,
                                                     const char *buffer,
                                                     unsigned length) {
  (void)payload;
  (void)buffer;
  (void)length;
}

bool tree_sitter_duckdbsql_external_scanner_scan(void *payload, TSLexer *lexer,
                                              const bool *valid_symbols) {
  (void)payload;
  while (iswspace(lexer->lookahead)) {
    lexer->advance(lexer, true);
  }
  // Prefer established SQL tokens before speculative template-content tokens.
  // Error-recovery states can advertise both token families at once.
  if (valid_symbols[BLOCK_COMMENT] && lexer->lookahead == '/') {
    return scan_block_comment(lexer);
  }
  if (valid_symbols[DOLLAR_QUOTED_STRING] && lexer->lookahead == '$') {
    return scan_dollar_quoted_string(lexer);
  }
  if (lexer->lookahead == '{' &&
      (valid_symbols[JINJA_RAW_BLOCK] || valid_symbols[JINJA_STATEMENT] ||
       valid_symbols[JINJA_COMMENT])) {
    lexer->advance(lexer, false);
    if (lexer->lookahead == '%') {
      int token = scan_jinja_percent_token(
          lexer, valid_symbols[JINJA_RAW_BLOCK]);
      if (token == 2) {
        lexer->result_symbol = JINJA_RAW_BLOCK;
        return true;
      }
      if (token == 1 && valid_symbols[JINJA_STATEMENT]) {
        lexer->result_symbol = JINJA_STATEMENT;
        return true;
      }
      return false;
    }
    if (lexer->lookahead == '#' && valid_symbols[JINJA_COMMENT] &&
        scan_jinja_tag(lexer, '#', '#')) {
      lexer->result_symbol = JINJA_COMMENT;
      return true;
    }
    return false;
  }
  if (valid_symbols[TEMPLATE_IDENTIFIER_PREFIX] &&
      is_tag_start(lexer->lookahead)) {
    if (scan_template_identifier_prefix(lexer)) {
      return true;
    }
    return false;
  }
  if (valid_symbols[PYTHON_EXPRESSION]) {
    if (scan_python_expression(lexer, true)) {
      lexer->result_symbol = PYTHON_EXPRESSION;
      return true;
    }
  }
  if (valid_symbols[PYTHON_STRING_EXPRESSION]) {
    if (scan_python_expression(lexer, false)) {
      lexer->result_symbol = PYTHON_STRING_EXPRESSION;
      return true;
    }
  }
  if (valid_symbols[JINJA_EXPRESSION_CONTENT]) {
    if (scan_jinja_content(lexer, '}', '}', true)) {
      lexer->result_symbol = JINJA_EXPRESSION_CONTENT;
      return true;
    }
  }
  while (iswspace(lexer->lookahead)) {
    lexer->advance(lexer, true);
  }
  if (valid_symbols[BLOCK_COMMENT] && lexer->lookahead == '/') {
    return scan_block_comment(lexer);
  }
  if (valid_symbols[DOLLAR_QUOTED_STRING] && lexer->lookahead == '$') {
    return scan_dollar_quoted_string(lexer);
  }
  return false;
}
