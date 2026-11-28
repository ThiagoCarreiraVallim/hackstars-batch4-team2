/**
 * Base do Vitest. `coverage: true` liga o limite mínimo de cobertura (80 % de linhas),
 * obrigatório em domain, integrations e auth. O script `test` desses pacotes roda com
 * `--coverage`, então o limite vale no pre-commit e na CI.
 *
 * @param {{ coverage?: boolean, environment?: 'node' }} [options]
 */
export function frotaVitestConfig(options = {}) {
  /** @type {Record<string, unknown>} */
  const test = {
    environment: options.environment ?? 'node',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
  };
  if (options.coverage) {
    test.coverage = {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/index.ts', 'src/**/__fixtures__/**'],
      reporter: ['text-summary', 'lcov'],
      thresholds: { lines: 80, functions: 80, statements: 80, branches: 75 },
    };
  }
  return { esbuild: { jsx: 'automatic' }, test };
}
