#include "tree_sitter/parser.h"

#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>
#include <wctype.h>

enum TokenType {
  BLOCK_COMMENT,
  DOLLAR_QUOTED_STRING,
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

void *tree_sitter_duckdb_external_scanner_create(void) { return NULL; }

void tree_sitter_duckdb_external_scanner_destroy(void *payload) {
  (void)payload;
}

unsigned tree_sitter_duckdb_external_scanner_serialize(void *payload,
                                                       char *buffer) {
  (void)payload;
  (void)buffer;
  return 0;
}

void tree_sitter_duckdb_external_scanner_deserialize(void *payload,
                                                     const char *buffer,
                                                     unsigned length) {
  (void)payload;
  (void)buffer;
  (void)length;
}

bool tree_sitter_duckdb_external_scanner_scan(void *payload, TSLexer *lexer,
                                              const bool *valid_symbols) {
  (void)payload;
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
