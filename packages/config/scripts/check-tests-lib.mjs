// Regra "todo código-fonte novo/alterado tem teste" usada no pre-commit.
// Lógica pura (sem git) para ser testada; o CLI fica em check-tests.mjs.

/** Fontes sujeitas à regra: .ts/.tsx dentro de apps/<x>/src ou packages/<x>/src. */
export const SOURCE_RE = /^(apps|packages)\/[^/]+\/src\/.+\.tsx?$/;

/** Arquivos de teste. */
export const TEST_RE = /\.(test|spec)\.tsx?$/;

/**
 * Exceções documentadas (CONTRIBUTING.md › Testes). Mantenha esta lista curta:
 * cada item precisa de um motivo.
 */
export const ALLOWLIST = [
  { re: /(^|\/)index\.tsx?$/, motivo: 'barrel (index) que só reexporta' },
  { re: /\.d\.ts$/, motivo: 'declaração de tipos' },
  { re: /\.config\.[cm]?tsx?$/, motivo: 'arquivo de configuração' },
  {
    re: /(^|\/)(page|layout|route|loading|error|global-error|not-found|template|default|manifest|robots|sitemap|icon|opengraph-image)\.tsx?$/,
    motivo: 'arquivo especial do Next.js (coberto por build/E2E)',
  },
  { re: /(^|\/)schemas?(\.tsx?$|\/)|\.schema\.tsx?$/, motivo: 'schema declarativo (zod/Drizzle)' },
  {
    re: /\.cli\.tsx?$/,
    motivo: 'entrypoint de CLI: só lê env e faz I/O; lógica fica em módulo testado',
  },
  { re: /(^|\/)(__fixtures__|__mocks__)\//, motivo: 'fixture/mock de teste' },
  {
    re: /^packages\/ui\/src\/components\/ui\//,
    motivo: 'código gerado pelo CLI do shadcn/ui (packages/ui/components.json)',
  },
];

/** @param {string} file */
export function isSubjectToRule(file) {
  return SOURCE_RE.test(file) && !TEST_RE.test(file);
}

/** @param {string} file @returns {string | null} motivo da exceção, se houver */
export function exemptionReason(file) {
  return ALLOWLIST.find(({ re }) => re.test(file))?.motivo ?? null;
}

/**
 * Caminhos aceitos como teste de `file`: irmão `x.test.ts(x)` ou `__tests__/x.test.ts(x)`.
 * @param {string} file
 */
export function testCandidates(file) {
  const stem = file.replace(/\.tsx?$/, '');
  const slash = stem.lastIndexOf('/');
  const dir = stem.slice(0, slash);
  const name = stem.slice(slash + 1);
  return ['ts', 'tsx'].flatMap((ext) => [
    `${stem}.test.${ext}`,
    `${dir}/__tests__/${name}.test.${ext}`,
  ]);
}

/**
 * @param {string[]} stagedFiles arquivos adicionados/modificados no commit
 * @param {Set<string>} indexFiles todos os arquivos no índice do git (versionados + staged)
 * @returns {{ file: string, expected: string[] }[]} fontes sem teste correspondente
 */
export function findMissingTests(stagedFiles, indexFiles) {
  return stagedFiles
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => isSubjectToRule(file) && exemptionReason(file) === null)
    .map((file) => ({ file, expected: testCandidates(file) }))
    .filter(({ expected }) => !expected.some((candidate) => indexFiles.has(candidate)));
}
