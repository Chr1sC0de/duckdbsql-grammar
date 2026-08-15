#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const grammar = JSON.parse(readFileSync(resolve(projectRoot, 'src/grammar.json'), 'utf8'));
const highlights = readFileSync(resolve(projectRoot, 'queries/highlights.scm'), 'utf8');

const keywordNodes = Object.keys(grammar.rules).filter(name => name.startsWith('keyword_'));
const capturedKeywords = new Set(
  [...highlights.matchAll(/\(keyword_([a-z0-9_]+)\)/g)]
    .map(match => `keyword_${match[1]}`),
);

// These tokens inherit their capture from their named literal parent.
const capturedThroughParent = new Map([
  ['keyword_false', 'boolean_literal'],
  ['keyword_null', 'null_literal'],
  ['keyword_true', 'boolean_literal'],
]);

const missing = keywordNodes.filter(
  name => !capturedKeywords.has(name)
    && !highlights.includes(`(${capturedThroughParent.get(name)})`),
);

if (missing.length > 0) {
  console.error(`Keyword nodes missing from highlights.scm: ${missing.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log(`${keywordNodes.length} keyword nodes have highlight coverage.`);
}
