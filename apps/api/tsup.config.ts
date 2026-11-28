import { defineConfig } from 'tsup';

// Os pacotes @frota/* exportam TypeScript sem build: entram no bundle. O resto
// (dependencies) fica externo e vem do node_modules. Com emitDecoratorMetadata no
// tsconfig, o tsup usa o SWC para gerar os metadados de que o NestJS precisa.
export default defineConfig({
  entry: ['src/main.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  outDir: 'dist',
  sourcemap: true,
  clean: true,
  noExternal: [/^@frota\//],
});
