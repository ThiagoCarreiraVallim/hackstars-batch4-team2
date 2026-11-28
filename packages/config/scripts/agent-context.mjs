#!/usr/bin/env node
// pnpm agents:sync   gera o steering do Kiro a partir das fontes e confere o contexto
// pnpm agents:check  só confere (usado pelo lint-staged; o teste faz o mesmo na CI)
// Regras e fontes: agent-context-lib.mjs e docs/AGENTES.md.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GENERATED_MARK,
  STEERING_DIR,
  checkAgentContext,
  collectSources,
  expectedSteering,
  steeringFiles,
} from './agent-context-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const checkOnly = process.argv.includes('--check');

if (!checkOnly) {
  const { skills, agents } = collectSources(root);
  const expected = expectedSteering({ skills: skills.filter((s) => s.name), agents });
  mkdirSync(join(root, STEERING_DIR), { recursive: true });
  for (const [path, content] of expected) writeFileSync(join(root, path), content);
  for (const path of steeringFiles(root)) {
    const generated = readFileSync(join(root, path), 'utf8').includes(GENERATED_MARK);
    if (generated && !expected.has(path)) rmSync(join(root, path));
  }
  console.info(`Steering do Kiro gerado: ${expected.size} arquivos em ${STEERING_DIR}/.`);
}

const problems = checkAgentContext(root);
if (problems.length > 0) {
  console.error('\nContexto dos agentes com problema:\n');
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('\nVeja docs/AGENTES.md.\n');
  process.exit(1);
}
if (checkOnly) console.info('Contexto dos agentes em dia.');
