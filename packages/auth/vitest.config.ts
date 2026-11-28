import { frotaVitestConfig } from '@frota/config/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig(frotaVitestConfig({ coverage: true }));
