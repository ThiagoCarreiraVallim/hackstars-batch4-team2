import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import nextVitals from 'eslint-config-next/core-web-vitals';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Regras base para todo o monorepo (TS/JS, Node). */
export const base = [
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/dist/**',
      '**/coverage/**',
      // ambiente Python do agente (uv sync / uv run em apps/agent)
      '**/.venv/**',
      '**/next-env.d.ts',
      'packages/db/drizzle/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
    },
  },
  {
    // scripts de CLI podem escrever no console
    files: ['**/*.cli.ts', '**/scripts/**', 'infra/**'],
    rules: { 'no-console': 'off' },
  },
  prettier,
];

/**
 * Regras do Next.js (core-web-vitals) restritas ao diretório do app.
 * @param {string} dir caminho do app relativo à raiz, ex.: 'apps/web'
 */
export function nextApp(dir) {
  const files = [`${dir}/**/*.{js,jsx,mjs,ts,tsx}`];
  return [
    ...nextVitals.map((config) => ({ ...config, files })),
    {
      files,
      languageOptions: { globals: { ...globals.browser } },
      settings: { next: { rootDir: `${dir}/` } },
    },
    prettier,
  ];
}
