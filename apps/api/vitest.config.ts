import { frotaVitestConfig } from '@frota/config/vitest';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC no lugar do esbuild: o NestJS precisa de emitDecoratorMetadata nos testes também.
const base = frotaVitestConfig();
export default defineConfig({
  ...base,
  plugins: [swc.vite({ module: { type: 'es6' } })],
  // carregar NestJS + Swagger pela 1ª vez é lento no Windows: folga nos timeouts
  test: {
    ...base.test,
    setupFiles: ['reflect-metadata'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
