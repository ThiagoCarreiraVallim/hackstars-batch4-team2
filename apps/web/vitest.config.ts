import { fileURLToPath } from 'node:url';
import { frotaVitestConfig } from '@frota/config/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  ...frotaVitestConfig(),
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
