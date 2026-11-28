#!/usr/bin/env node
// Pre-commit: bloqueia o commit se um fonte novo/alterado em apps/*/src ou packages/*/src
// não tiver teste correspondente no índice do git. Exceções: check-tests-lib.mjs › ALLOWLIST.
import { execFileSync } from 'node:child_process';
import { findMissingTests } from './check-tests-lib.mjs';

/** @param {string[]} args */
const git = (args) =>
  execFileSync('git', args, { encoding: 'utf8' })
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const staged = git(['diff', '--cached', '--name-only', '--diff-filter=AM']);
const indexFiles = new Set(git(['ls-files', '--cached']));
const missing = findMissingTests(staged, indexFiles);

if (missing.length > 0) {
  console.error('\n✖ Commit bloqueado: fonte sem teste unitário correspondente.\n');
  for (const { file, expected } of missing) {
    console.error(`  ${file}\n    → crie e adicione ao commit: ${expected[0]}`);
  }
  console.error('\nExceções permitidas: CONTRIBUTING.md › Testes.\n');
  process.exit(1);
}
