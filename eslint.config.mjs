import { base, nextApp } from '@frota/config/eslint';

export default [
  ...base,
  ...nextApp('apps/web'),
  {
    // NestJS: tipos do construtor viram metadados de DI; não podem virar import type.
    files: ['apps/api/**/*.ts'],
    languageOptions: {
      parserOptions: { emitDecoratorMetadata: true, experimentalDecorators: true },
    },
  },
];
