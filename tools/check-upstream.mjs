#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const duckdbRoot = resolve(process.argv[2] ?? 'vendor/duckdb');
const manifestPath = resolve(projectRoot, 'upstream/coverage.json');
const grammarPath = resolve(projectRoot, 'grammar.js');
const pegPath = resolve(
  duckdbRoot,
  'extension/autocomplete/grammar/statements/common.gram',
);
const bisonPath = resolve(
  duckdbRoot,
  'third_party/libpg_query/grammar/statements',
);
const pegDirectory = resolve(
  duckdbRoot,
  'extension/autocomplete/grammar/statements',
);

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const commonGrammar = readFileSync(pegPath, 'utf8');
const localGrammar = readFileSync(grammarPath, 'utf8');

const statementBlock = commonGrammar.match(/^Statement\s*<-([\s\S]*?)(?=\n\n)/m);
if (statementBlock === null) {
  throw new Error(`Could not find Statement in ${pegPath}`);
}

const pegStatements = [...statementBlock[1].matchAll(/\b([A-Z][A-Za-z0-9_]*Statement)\b/g)]
  .map(match => match[1]);
const pegFiles = readdirSync(pegDirectory)
  .filter(name => name.endsWith('.gram'))
  .sort();
const bisonFiles = readdirSync(bisonPath)
  .filter(name => name.endsWith('.y'))
  .sort();
const localRules = new Set(
  [...localGrammar.matchAll(/^    ([a-z_][a-z0-9_]*):/gm)].map(match => match[1]),
);

const differences = [];

function compareInventory(label, actual, expected) {
  const actualSet = new Set(actual);
  const expectedSet = new Set(expected);
  const untracked = actual.filter(item => !expectedSet.has(item));
  const stale = expected.filter(item => !actualSet.has(item));
  if (untracked.length > 0) {
    differences.push(`${label}: untracked upstream entries: ${untracked.join(', ')}`);
  }
  if (stale.length > 0) {
    differences.push(`${label}: entries absent upstream: ${stale.join(', ')}`);
  }
}

compareInventory(
  'PEG statements',
  pegStatements,
  Object.keys(manifest.peg_statement_rules),
);
compareInventory(
  'PEG statement files',
  pegFiles,
  Object.keys(manifest.peg_files),
);
compareInventory(
  'Bison statement files',
  bisonFiles,
  Object.keys(manifest.legacy_bison_files),
);

for (const [source, rules] of Object.entries({
  ...manifest.peg_statement_rules,
  ...manifest.peg_files,
  ...manifest.legacy_bison_files,
})) {
  for (const rule of rules) {
    if (!localRules.has(rule)) {
      differences.push(`${source}: mapped local rule does not exist: ${rule}`);
    }
  }
}

let upstreamCommit;
try {
  upstreamCommit = execFileSync('git', ['-C', duckdbRoot, 'rev-parse', 'HEAD'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
} catch {
  upstreamCommit = null;
}

if (upstreamCommit !== null && upstreamCommit !== manifest.baseline.commit) {
  differences.push(
    `DuckDB checkout is ${upstreamCommit}; expected ${manifest.baseline.commit} (${manifest.baseline.tag})`,
  );
}

if (differences.length > 0) {
  console.error('DuckDB coverage check failed:');
  for (const difference of differences) {
    console.error(`- ${difference}`);
  }
  process.exitCode = 1;
} else {
  console.log(
    `DuckDB ${manifest.baseline.tag}: ${pegStatements.length} PEG statements, `
      + `${pegFiles.length} PEG files, and ${bisonFiles.length} Bison statement files `
      + 'are mapped to local grammar rules.',
  );
}
